# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What lives here

The timer context lives here. The contexts directory holds **only the context object and its consumer hook** — providers live elsewhere.

## TimerContext

`TimerContext` carries a `UseTimerReturn | null` (from `@/types/timer.types`). It is a global singleton:

- **Provider**: `components/features/timer/TimerProvider.tsx` — calls `useTimer()` and mounts `TimerContext.Provider`. Mounted in `app/layout.tsx` wrapping the entire app.
- **Consumer hook**: `useTimerContext()` — asserts non-null and returns `UseTimerReturn`. Used by `TimerContainer` and `TimerDashboardHeader` to destructure `{ state, actions, hasSession }`.

Because the provider is in `components/features/timer/` (not here), the context object itself is exported as a default and the consumer hook as a named export. Don't move the provider here — it lives next to `useTimer` intentionally.

## Pattern: context vs store

The timer context exposes `useTimer()` to its subtree. Time-entry commands refresh the Zustand lists directly; no list context is needed.
