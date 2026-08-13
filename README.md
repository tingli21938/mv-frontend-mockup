# Model Vaults onboarding mockup

Interactive Cohere-style prototype: empty state → create wizard → vault detail.

## Open it

```bash
python3 -m http.server 5173
```

Visit http://localhost:5173

## Flow

1. Empty Vaults page (no vault, no usage).
2. **New Vault** → Configure (pricing, M/L, replicas).
3. Trial terms → acknowledge → Create.
4. Detail + list/usage appear; usage starts at **$0**.
5. **Reset demo** (or Delete Vault) to replay.

## Pain points covered

| Pain point | Fix |
|---|---|
| What is a Vault? | Collapsible single-tenant explanation |
| Cost at create | Live floor / peak estimate |
| M / L | Size guide + hint |
| Min / max replicas | Autoscaling + billing callout |
| Trial surprise | Dedicated terms step |
| Cost during trial | Estimated value · $0 due |
| Monitoring | Explains ops telemetry vs billing |
