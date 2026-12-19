# Kevixo phase 3 implementation plan
1. Hand-author golden facts and old defect tests; verify red.
2. Add decision facts using existing replay, evaluator, deck and pot-odds tools. Constrain direct draws to one remaining card, not winning outs.
3. Replace free-form output with verifier-matched local facts and context-specific strategy/practice selections. Keep report API and fail closed. Keep credentials and provider diagnostics off the wire/logs.
4. Full regressions and sandbox budget; bundle a bounded synthetic-only real test on Windows. Compare audited outputs, throughput and launch gates.
