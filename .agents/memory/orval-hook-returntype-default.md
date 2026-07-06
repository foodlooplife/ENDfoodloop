---
name: Orval generic hook ReturnType default collapse
description: ReturnType<typeof useOrvalHook> without explicit type arg resolves data to {} instead of the real response type.
---

Orval-generated query hooks (`useGetX<TData = ResponseType, TError = ...>`) are generic with a default TData. When you write a prop/type as `ReturnType<typeof useGetX>` (no type argument), TypeScript does NOT reliably substitute the default — the resulting `.data` field can collapse to `{}`, causing "Property does not exist on type '{}'" errors on consumers even though the hook itself works fine at the call site.

**Why:** happened when factoring a feed-consuming child component's props type from a parent's hook return type during the FoodLoop Community screen merge (Task involving discover.tsx + connect.tsx consolidation).

**How to apply:** always instantiate explicitly: `ReturnType<typeof useGetX<ResponseType>>`, importing the named response type from the generated schemas barrel. Applies to any orval/react-query generated hook used as a type source, not just community feed.
