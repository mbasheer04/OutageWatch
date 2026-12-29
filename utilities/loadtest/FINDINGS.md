# Findings

## v2: load balancer, two API servers, cheaper map requests

**v2 handles at least 400 map moves a second, up from 25, and keeps working when an API
server dies.** 400 is the highest the test goes, so its real limit isn't known yet.

Same targets and test data as v1 below, but **not a like-for-like comparison**. v2 hides
outages restored over 24 hours ago, so it showed about 2,300 of the 10,000 outages. v1 showed
them all. A fair rerun needs about 44,000 outages, to put 10,000 on the map:
`run.py ramp --version v2 --outages 44000`.

| Map moves/s | p95 | Failed | API CPU (each server) | Postgres CPU | Redis CPU |
|---|---|---|---|---|---|
| 50 | 7 ms | 0% | 11% | 1% | 2% |
| 100 | 13 ms | 0% | 22% | 2% | 4% |
| 200 | 6 ms | 0% | 26% | 2% | 5% |
| 400 | 12 ms | 0% | 57% | 2% | 9% |

Source: [ramp, 29 December 2026](results/v2-ramp-10000-cache-20261229-133151.json)

- **Most of the gain is from cheaper requests, not the second server.** Each one uses about
  3 ms of API CPU, down from 15 ms. The largest responses are about 250 KB, down from 1.2 MB.
- **Some of that is only from showing fewer outages.** How much wasn't measured.
- The API's CPU is still the busiest part, so it's likely to be the next limit.

### A sudden crowd

The same 200 people, on top of 10 map moves a second.

- **Nobody noticed.** No requests failed, and the crowd's p95 was 7 ms. In v1, 67% of their
  requests failed, but with over four times as many outages on the map.
- API CPU peaked at 18% on each server.

Source: [spike, 29 December 2026](results/v2-spike-10000-cache-crowd200-20261229-134535.json)

### One API server dies

Killed for 20 seconds under light traffic, with 1,000 outages.

- **Everything kept working.** No requests failed and no confirmed reports were lost.
- Some reports took about 2 seconds, which matches the load balancer's connection timeout
  before it tries the other server.

Source: [API killed, 29 December 2026](results/v2-failure-api-killed-20261229-132308.json)

### One API server freezes

It hangs for 20 seconds instead of crashing, so nothing refuses the connection.

- **A few requests failed:** 1.2% for busy map areas, 2.5% for new ones and 7.4% for reports.
- No confirmed reports were lost, but 6 were saved after the sender was told they had failed.
  Sending again from the app reuses the report's ID, so it shouldn't be saved twice.

Source: [API frozen, 29 December 2026](results/v2-failure-api-frozen-20261229-132500.json)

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

## What we changed for v2

| Change | Why | Did it work? |
|---|---|---|
| 1. Load balancer and 2 API servers | The API ran out of CPU first, and everything stopped when it died | Yes: the app survives losing a server |
| 2. Cheaper map requests | Large responses are slow however many servers there are | Yes: about 5 times less CPU per request, partly from showing fewer outages |

Both were tested together, so how much capacity each one added wasn't measured separately.

**Not yet: read replicas.** Postgres never went above 5% CPU, so they wouldn't help this load.

## Not tested yet

- Traffic with reports (`mixed`)
- Redis or Postgres failing (`chaos.py redis` and `chaos.py db`)
- v2 with as many outages on the map as v1 (`--outages 44000`)
- More than 10,000 outages
- More than 400 map moves a second
