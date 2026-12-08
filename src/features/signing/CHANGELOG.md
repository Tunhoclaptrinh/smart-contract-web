# Signing changelog

## 2026-12-08

- Keep the public verification grid within a 390 px viewport when a result contains an unbroken SHA-256 digest. Allow the digest to wrap; preserve the existing page and card layout.
- Use signer names stored in an existing session instead of calling the restricted identity directory. Assigned suppliers can open their signing flow without an unrelated 403 blocking the page; pre-session setup keeps its directory lookup.
