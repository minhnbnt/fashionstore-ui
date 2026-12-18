import { getMeQueryKey } from '@generated/endpoints/users/users'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import {
  sendPasswordReset,
  signInWithGoogle,
  signInWithPassword,
  signOutEverywhere,
  signUpWithPassword,
  updateUserPassword,
} from '../lib/auth'
import { SESSION_KEY } from './useSession'

import type { Credentials } from '@/types/auth'

export function useSignIn() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: function (creds: Credentials) {
      return signInWithPassword(creds)
    },
    onSuccess: function (session) {
      queryClient.setQueryData(SESSION_KEY, session)
    },
  })
}

export function useSignUp() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: function (creds: Credentials) {
      return signUpWithPassword(creds)
    },
    onSuccess: function (session) {
      queryClient.setQueryData(SESSION_KEY, session)
    },
  })
}

export function useSignOut() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: function () {
      return signOutEverywhere()
    },
    onSuccess: function () {
      queryClient.setQueryData(SESSION_KEY, null)
      // Profile của user cũ không được sống qua lần đăng nhập tiếp theo.
      queryClient.removeQueries({ queryKey: getMeQueryKey() })
    },
  })
}

export function usePasswordReset() {
  return useMutation({
    mutationFn: function (input: { email: string; captchaToken?: string }) {
      return sendPasswordReset(input.email, input.captchaToken)
    },
  })
}

export function useUpdatePassword() {
  return useMutation({
    mutationFn: function (password: string) {
      return updateUserPassword(password)
    },
  })
}

export function useSignInWithGoogle() {
  return useMutation({
    mutationFn: function () {
      return signInWithGoogle()
    },
  })
}
