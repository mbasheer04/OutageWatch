# Findings

## v1: one API server, Postgres, Redis

**v1 handles 25 map moves a second. It misses the targets at 50 and collapses at 75.**

Targets: p95 under 200 ms, under 1% of requests failed. Tested with 10,000 outages,
reads only, cache on.

| Map moves/s | p95 | Failed | API CPU | Postgres CPU | Redis CPU |
|---|---|---|---|---|---|
| 25 | 60 ms | 0% | 38% | 1% | 2% |
| 50 | 442 ms | 0% | 78% | 1% | 3% |
| 75 | 5,000 ms (timeout) | 12.2% | 97% | 3% | 3% |

Source: [ramp, 26 December 2026](results/v1-ramp-10000-cache-20261226-183328.json)

- **The API's CPU is the bottleneck.** Postgres and Redis are almost idle.
- **Each request is expensive**, at about 15 ms of API CPU. The largest responses are
  about 1.2 MB.

### A sudden crowd

200 people opened the app within 5 seconds, on top of 10 map moves a second.

- **The app was unusable for about 35 seconds.** 67% of the crowd's requests failed, and
  28% of everyone else's. For 10 of those seconds, nothing worked at all.
- It met the targets again 40 seconds after the crowd arrived, without a restart.
- API CPU was at 96-98% for most of it. Postgres stayed at 5% or less, and Redis at 8%
  or less.

Source: [spike, 26 December 2026](results/v1-spike-10000-cache-crowd200-20261226-193314.json)

### The API server dies

Killed for 20 seconds under light traffic, with 1,000 outages.

- **Everything stopped.** Only 1% of requests worked, even for cached map areas.
- It worked again 2 seconds after being started, and no confirmed reports were lost.
- The test started it again by hand. Nothing in v1 would do that by itself.

Source: [API killed, 26 December 2026](results/v1-failure-api-killed-20261226-201105.json)

## What to change

| Change | Why | How we'll know it worked |
|---|---|---|
| 1. Load balancer and 2 API servers | The API runs out of CPU first, and everything stops when it dies | Passes at 50 a second, fewer failures in the crowd test, and keeps working when one server is killed |
| 2. Cheaper map requests | Large responses are slow however many servers there are | Less CPU per request, and smaller responses |

Make one change at a time and rerun the same tests, to see what each one gained.

**Not yet: read replicas.** Postgres never went above 5% CPU, so they wouldn't help this load.

## Not tested yet

- Traffic with reports (`mixed`)
- Redis or Postgres failing (`chaos.py redis` and `chaos.py db`)
- More than 10,000 outages
