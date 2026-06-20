/* Curriculum data. Bodies use a tiny markdown subset (## ### - `code` **bold** *italic* [t](url)). */
const CURRICULUM = {
  modules: [

  /* ============================================================ 1 */
  {
    id: "system-design",
    title: "System Design Foundations",
    icon: "🏗️",
    summary: "The vocabulary and building blocks every design conversation assumes you already know.",
    topics: [
      {
        id: "scaling-basics",
        title: "Scaling: Vertical, Horizontal & Statelessness",
        tl: "Stateless horizontal scaling is the default; everything hard is about the state you couldn't make stateless.",
        body:
`## The two axes
**Vertical** = bigger box (more CPU/RAM). Simple, zero code change, but a hard ceiling and a single failure domain. **Horizontal** = more boxes behind a balancer. Near-unlimited, fault-tolerant, but only works if requests don't depend on *which* box they hit.

## Statelessness is the unlock
A service is **stateless** when any instance can serve any request — no in-memory session, no local files, no "sticky" affinity. Push state to shared stores (DB, Redis, object storage). Then scaling is just "add instances," and instances are cattle, not pets (kill and replace freely).

## Where state hides
- **Sessions** → move to a signed cookie or Redis.
- **Uploads / temp files** → object storage (S3), not local disk.
- **In-memory caches** → fine, but treat as a warm-up optimization, never a source of truth.
- **WebSocket connections** → inherently stateful; use a shared pub/sub (Redis/NATS) so any node can publish to a socket held by another.

## Vocabulary you'll use constantly
**Throughput** (req/s) vs **latency** (time per req) — you optimize one at the cost of the other. **p50/p95/p99** — averages lie; tail latency is what users feel. **Single point of failure (SPOF)** — anything with one instance. **Blast radius** — how much breaks when one thing fails.`,
        staff: "You're rarely the one writing the scaling code — you're the one who spots that a 'stateless' service quietly relies on a local cache, and who decides which state is worth the cost of distributing versus keeping a deliberate single-writer. Naming the hidden state early saves a re-architecture later."
      },
      {
        id: "estimation",
        title: "Back-of-the-Envelope Estimation",
        tl: "Order-of-magnitude math decides architecture before a single line is written.",
        body:
`## Why it matters
Estimation tells you whether a problem fits in RAM, needs a cache, needs sharding, or is impossible as stated. Being roughly right in a meeting is worth more than being exactly right next week.

## Numbers worth memorizing
- L1 cache ~1ns, RAM ~100ns, SSD random read ~100µs, network round-trip within a DC ~0.5ms, cross-region ~50–150ms, disk seek (HDD) ~10ms.
- A modern server: ~tens of thousands of simple req/s; a single Postgres box: low thousands of write TPS comfortably.
- 1 day ≈ 86,400s ≈ \`~10^5\`s. So **1M events/day ≈ ~12/s** — tiny. **1B/day ≈ ~12K/s** — now you're designing.

## The method
1. Convert to per-second (divide daily by ~100k).
2. Estimate per-item size → storage/day, /year.
3. Apply read:write ratio (often 100:1 for consumer apps) — reads usually justify caching/replicas.
4. Add peak factor (2–10× average) for capacity.

## Example
"Store user activity, 100M users, 20 events/user/day." → 2B/day ≈ ~23K writes/s average, ~100K/s peak. At 200 bytes each → ~400GB/day → that's sharding + a streaming pipeline, not one Postgres table.`,
        staff: "The estimate is a forcing function in a room full of opinions. When someone proposes a design, a 30-second calculation ('that's 80K writes/s on one primary — won't hold') ends the debate with arithmetic instead of authority. Do the math out loud; it's the most persuasive thing in the room."
      },
      {
        id: "load-balancing",
        title: "Load Balancing",
        tl: "Spread traffic, hide failures, and decide how much the balancer needs to understand the request.",
        body:
`## What it does
Sits in front of N instances, distributes requests, and removes unhealthy ones via **health checks**. The thing that makes horizontal scaling real.

## Layer 4 vs Layer 7
- **L4 (transport):** routes by IP/port, blind to content. Fast, cheap, great for raw TCP/UDP. Can't do path routing or TLS termination of HTTP.
- **L7 (application):** understands HTTP — route by path/header/cookie, terminate TLS, retry, rate-limit, canary. More CPU, more power. (nginx, Envoy, ALB, HAProxy.)

## Algorithms
**Round-robin** (default), **least-connections** (uneven request cost), **consistent hashing** (sticky to a node by key — used for caches/sharding so adding a node only remaps 1/N of keys, not all of them), **weighted** (heterogeneous instances).

## Things that bite
- **Health checks**: shallow (is the port open?) misses a wedged app; deep (hit a real endpoint that touches the DB) can cascade-fail your whole fleet if the DB blips. Tune carefully.
- **Sticky sessions** undo statelessness — avoid; if you must, you've signaled state you should have externalized.
- **Thundering herd** on failover: all clients reconnect at once. Use jittered backoff.
- LBs are themselves a SPOF — they run in redundant pairs with health-checked DNS/anycast in front.`,
        staff: "The interesting decisions are at L7: where to terminate TLS, whether the mesh or the edge owns retries (double-retrying is an outage amplifier), and how aggressive health checks should be without turning a dependency hiccup into a fleet-wide eviction. These are the failure modes you'll be explaining in a postmortem."
      },
      {
        id: "caching",
        title: "Caching Strategies",
        tl: "Caching is borrowing speed against correctness; the whole skill is managing the debt (invalidation).",
        body:
`## The patterns
- **Cache-aside (lazy):** app checks cache, on miss reads DB and populates. Most common. Risk: stale entries, and a **cache stampede** when a hot key expires and 1000 requests hit the DB at once (fix: per-key lock / "single-flight", or probabilistic early refresh).
- **Read-through / write-through:** cache library handles DB I/O. Write-through keeps cache fresh but slows writes.
- **Write-behind:** write to cache, flush to DB async — fast, risks data loss on crash.

## Layers (each ~10× the last)
Browser → CDN → API/app in-memory → distributed cache (Redis) → DB buffer pool. Cache at the highest layer you can correctly invalidate.

## Invalidation — the hard part
- **TTL:** simplest, accept bounded staleness. Tune per data volatility.
- **Explicit eviction** on write: precise but easy to miss a path → silent staleness.
- **Versioned keys** (\`user:42:v7\`): never invalidate, just write a new key; old ones age out. Elegant for immutable-ish data.

## Eviction policies
**LRU** (default), **LFU** (frequency), **TTL**. Watch the **hit ratio** — below ~80% the cache may be costing more (extra hop + memory) than it saves.`,
        staff: "Two failure modes you'll own: the cache that became a silent source of truth (nobody knows the DB value anymore), and the stampede that turns a cache node restart into a database outage. Decide *what bounded staleness the product can tolerate* — that single number drives every caching decision, and it's a product conversation, not a technical one."
      },
      {
        id: "cdn",
        title: "CDNs & The Edge",
        tl: "Move bytes and increasingly compute close to users; latency is the speed of light plus round-trips.",
        body:
`## What a CDN is
A globally distributed cache of **edge** servers (PoPs). Users hit the nearest one; cache hits never touch your origin. Cuts latency (geography) and offloads origin (cost + resilience).

## What to put on it
- **Static assets** (JS/CSS/images/video) — the classic win.
- **Cacheable API responses** via \`Cache-Control\` headers (\`public, max-age=...\`, \`s-maxage\` for shared caches, \`stale-while-revalidate\` to serve stale instantly while refreshing).
- **Whole pages** for read-heavy sites (with smart purging).

## Control levers
- **Cache keys:** by URL + chosen headers/query. Beware caching per-user data publicly (a real breach vector).
- **Purge/invalidate:** by URL or tag/surrogate-key. Or just **versioned URLs** (\`app.7f3a.js\`) — immutable, cache forever, change the name to "invalidate".
- **Origin shield:** an intermediate cache layer so a cold global edge doesn't stampede origin.

## The edge is now compute
Cloudflare Workers, Lambda@Edge, Fastly Compute run code at the PoP: auth, A/B routing, personalization, redirects — close to the user, far from your servers. Constraint: tiny CPU/memory budget, no local state.`,
        staff: "The edge is where 'fast' is actually won — but it's also where the scariest correctness bugs live: caching an authenticated response publicly leaks user data globally and instantly. Treat cache keys and `Vary`/`Cache-Control` headers as a security surface, not a performance knob."
      },
      {
        id: "api-design",
        title: "API Design: REST, gRPC, GraphQL",
        tl: "The contract outlives the implementation; design it for the consumers and the next five years.",
        body:
`## REST/HTTP
Resources + verbs. Get the basics right: correct status codes (2xx/4xx/5xx — 4xx is the *client's* fault, 5xx is yours), idempotent \`PUT/DELETE\`, pagination (cursor over offset for large/changing sets), filtering, and consistent error bodies (\`{code, message, details}\`). Strong default for public/partner APIs — cacheable, debuggable with curl, universally understood.

## gRPC
Binary (Protobuf) over HTTP/2, schema-first, codegen'd clients, streaming built in. Low latency, small payloads, strict contracts — ideal for **internal service-to-service**. Weak in browsers (needs a proxy) and harder to debug by hand.

## GraphQL
One endpoint, client specifies exactly the fields it wants — kills over/under-fetching for rich, varied frontends (mobile + web + partners). Costs: server complexity, caching is hard (it's all POST), and the **N+1 query** trap (solve with DataLoader/batching). Watch for unbounded query depth → DoS.

## Choosing
- Public/partner, cache-friendly → **REST**.
- Internal microservices, perf-critical → **gRPC**.
- Many heterogeneous clients, evolving UI data needs → **GraphQL** (often as a gateway over REST/gRPC).

Cross-cutting: **versioning** (\`/v2\`, or additive evolution), **pagination**, **idempotency keys** for writes, **auth** (scopes), and clear **deprecation** policy.`,
        staff: "The protocol matters less than the contract discipline: backward compatibility, sane errors, and a deprecation path. You'll mostly be stopping teams from leaking internal DB shapes into public APIs and from shipping a 'v2' every quarter. A good API is one you can evolve without a coordinated multi-team deploy."
      },
      {
        id: "rate-limiting",
        title: "Rate Limiting & Idempotency",
        tl: "Protect the system from clients (and clients from themselves); make retries safe.",
        body:
`## Why rate limit
Fairness (one tenant can't starve others), abuse/DoS protection, and cost control. Also protects *downstreams* — a limiter is a load-shedding valve.

## Algorithms
- **Token bucket:** tokens refill at rate R, burst up to B. Smooth, allows bursts. The common default.
- **Leaky bucket:** constant outflow, queues/drops excess. Smooths bursts away.
- **Fixed window:** simple counter per minute; suffers boundary bursts (2× at the window edge).
- **Sliding window (log/counter):** accurate, more memory. Good middle ground.

Distributed enforcement: keep counters in **Redis** (atomic INCR + TTL, or a Lua script for token bucket) so all nodes share state.

## Responses
Return \`429\`, a \`Retry-After\` header, and \`X-RateLimit-*\` so good clients self-throttle. Always **shed load gracefully** rather than fall over.

## Idempotency (the other half)
Networks retry; without idempotency, a retried "charge card" charges twice. Make writes safe to repeat:
- **Idempotency keys:** client sends a unique key; server stores the result keyed by it and returns the same response on replay.
- **Natural idempotency:** \`PUT\` (set to value) over \`POST\` (append); upserts; dedupe on a unique constraint.
- Pair with **exactly-once-ish** semantics in messaging (see Distributed Systems).`,
        staff: "Idempotency is the unglamorous thing that prevents the worst incidents — double charges, duplicate emails to a million users. Push it down as a platform primitive (a shared idempotency-key middleware) rather than letting each team reinvent it badly. The teams that skip it find out during their first network partition."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "The canonical references for this module — read these, not a hundred blog posts.",
        body:
`## Read
- **Designing Data-Intensive Applications** — Kleppmann. The single most important book for this whole path; chapters 1–6 cover most of system design's foundations.
- **System Design Interview** (Vol 1 & 2) — Alex Xu. Concrete worked designs; great for building reps.
- **The System Design Primer** (GitHub, donnemartin) — free, broad index with the latency numbers table.

## Practice
- Pick a product you use (Twitter feed, Uber dispatch, a URL shortener) and design it end-to-end on paper: estimate scale, draw the data flow, name the bottleneck, defend a trade-off.
- Re-derive the latency numbers from memory until the orders of magnitude are reflexive.

## Watch
- "Jeff Dean — Numbers Everyone Should Know" (the latency table's origin).
- AWS re:Invent / QCon architecture talks for real-world scale stories.`,
        staff: "Depth beats breadth: one design problem reasoned all the way to its failure modes teaches more than ten skimmed blog posts. Keep a running doc of trade-offs you've actually had to make — it becomes your design vocabulary."
      }
    ]
  },

  /* ============================================================ 2 */
  {
    id: "data",
    title: "Data at Scale",
    icon: "🗄️",
    summary: "You know Postgres — now learn what the database is actually doing, and what to reach for when one box isn't enough.",
    topics: [
      {
        id: "indexes",
        title: "Indexes & Query Planning",
        tl: "An index is a data structure you trade write speed and storage for read speed; the planner decides if it's worth it.",
        body:
`## B-tree (the default)
Sorted, balanced, O(log n) lookups. Serves equality **and** range (\`>\`, \`<\`, \`BETWEEN\`, \`ORDER BY\`, prefix \`LIKE 'abc%'\`). Almost every index you create is a B-tree.

## Other types (Postgres)
- **Hash:** equality only, rarely worth it over B-tree.
- **GIN:** multi-value columns — JSONB, arrays, full-text search.
- **GiST/BRIN:** geo/range data; BRIN is tiny, great for naturally-ordered huge tables (time series).

## Composite indexes & order
\`(a, b, c)\` serves \`a\`, \`a,b\`, \`a,b,c\` — a **left-prefix** rule. It does *not* efficiently serve \`b\` alone. Put the most selective / most-filtered column first; put equality columns before range columns.

## Covering & the heap
A query that reads only indexed columns is an **index-only scan** (no table fetch). \`INCLUDE\` extra columns to cover hot queries.

## Read the plan
\`EXPLAIN (ANALYZE, BUFFERS)\`. Learn to spot: **Seq Scan** on a big table (missing index), **Nested Loop** over many rows (should be hash/merge join), bad **row estimates** (stale stats → \`ANALYZE\`), and sorts spilling to disk.

## Costs
Every index slows \`INSERT/UPDATE/DELETE\` and costs storage. Index for your real query patterns; drop unused ones (\`pg_stat_user_indexes\`).`,
        staff: "Most 'we need a bigger database' problems are a missing or wrong index plus an N+1 query. Before anyone buys hardware or proposes sharding, the staff move is to pull the slow query log and the query plan. Teach your teams to read `EXPLAIN ANALYZE` — it's the highest-leverage database skill there is."
      },
      {
        id: "transactions",
        title: "Transactions, Isolation & MVCC",
        tl: "ACID gives you a contract; isolation levels are how much of that contract you're paying for.",
        body:
`## ACID
**Atomicity** (all-or-nothing), **Consistency** (constraints hold), **Isolation** (concurrent txns don't corrupt each other), **Durability** (committed = survives crash, via the write-ahead log).

## The anomalies isolation prevents
- **Dirty read:** see another txn's uncommitted write.
- **Non-repeatable read:** same row, different value within your txn.
- **Phantom:** same query, new rows appear.
- **Lost update / write skew:** two txns read-then-write and clobber each other.

## Levels (weak → strong)
\`READ COMMITTED\` (Postgres default — no dirty reads) → \`REPEATABLE READ\` (snapshot; in PG also blocks phantoms) → \`SERIALIZABLE\` (as if txns ran one at a time; PG uses SSI and may abort with a serialization error you must retry).

## MVCC
Postgres keeps **multiple row versions**; readers see a snapshot and never block writers (and vice versa). The cost: dead tuples accumulate → **\`VACUUM\`** (usually autovacuum) reclaims them. Long-running transactions hold back vacuum and bloat the table — a classic prod footgun.

## Practical
- Keep transactions **short**; never hold one open across a network call or user think-time.
- Choose the **weakest level that's correct**; upgrade specific spots with \`SELECT ... FOR UPDATE\` (pessimistic) or a version column (optimistic).`,
        staff: "The bug that reaches you is usually a write-skew under READ COMMITTED that 'works on my machine' and corrupts data under load — invisible until concurrency is high. Knowing which anomaly each level permits lets you prescribe the fix (bump isolation, add `FOR UPDATE`, or a unique constraint) instead of adding a sleep and hoping."
      },
      {
        id: "replication",
        title: "Replication & Read Scaling",
        tl: "Copy the data to more machines for reads and survival; pay for it in consistency and failover complexity.",
        body:
`## Why
- **Read scaling:** route reads to replicas (consumer apps are read-heavy).
- **High availability:** a replica is promoted if the primary dies.
- **Geo locality:** replicas near users; backups/analytics off the hot primary.

## Topologies
- **Single-leader (primary/replica):** all writes to one primary, streamed to replicas. Simple, no write conflicts. The default (Postgres streaming replication). Write throughput still capped by one primary → see Partitioning.
- **Multi-leader:** writes accepted in multiple regions; must resolve **conflicts** (last-write-wins loses data; or CRDTs/app logic). Use only when you truly need multi-region writes.
- **Leaderless (Dynamo-style, Cassandra):** write to several nodes, read from several, use quorums (\`W + R > N\`) for consistency. Tunable, highly available.

## The catch: replication lag
Async replication means replicas trail the primary by ms–seconds. **Read-your-own-writes** breaks: user posts, gets routed to a lagging replica, sees nothing. Fixes: read from primary after a write, sticky-to-primary for a window, or track a write timestamp/LSN and wait.

## Failover
Detecting a dead primary and promoting cleanly is genuinely hard: **split-brain** (two primaries) corrupts data; lost un-replicated writes; clients must re-discover the new primary. Use battle-tested tooling (Patroni, managed RDS), don't hand-roll.`,
        staff: "Replication lag is the silent source of 'impossible' bugs — the data *is* there, just not on the replica that answered. The judgment call is per-read: which reads can tolerate staleness (analytics, feeds) and which must hit the primary (a balance after a withdrawal). Make that routing explicit in the code, not accidental."
      },
      {
        id: "partitioning",
        title: "Partitioning & Sharding",
        tl: "When one machine can't hold the writes or the data, split it by key — and inherit a new class of problems.",
        body:
`## Vertical vs horizontal
**Vertical partitioning:** split columns/tables across stores (hot vs cold). **Horizontal partitioning (sharding):** split *rows* across nodes by a **shard key**. Sharding is what breaks the single-primary write ceiling.

## Choosing the shard key (the whole game)
- **Hash(key):** even distribution, but range queries hit every shard.
- **Range:** great for ranges, but risks **hotspots** (e.g. sharding by date → all writes on today's shard).
- Pick a key with high cardinality and even access. \`user_id\` is common; a low-cardinality or monotonic key (auto-increment, timestamp) is a trap.

## The costs you take on
- **Cross-shard queries & joins** become scatter-gather or are forbidden; denormalize instead.
- **Cross-shard transactions** need sagas/2PC (hard) — design so a transaction stays within one shard.
- **Rebalancing:** adding a shard. Naive \`hash % N\` remaps everything; use **consistent hashing** or fixed **virtual buckets** mapped to nodes.
- **Hot shards:** a celebrity user overloads one shard; may need to split or replicate hot keys.

## Before you shard
Exhaust the cheaper rungs first: indexes, read replicas, caching, archiving cold data, vertical scale-up, and Postgres native **partitioning** (one logical table, many physical partitions on one server — gets you partition pruning and easy data expiry without going distributed).`,
        staff: "Sharding is a one-way door — once cross-shard, you've given up easy joins and transactions forever. The staff contribution is usually to *prevent* premature sharding (most teams reach for it years early) and, when it's truly needed, to obsess over the shard key, because changing it later is a migration from hell."
      },
      {
        id: "nosql",
        title: "NoSQL & Polyglot Persistence",
        tl: "Different data shapes and access patterns want different stores; 'NoSQL' is four unrelated things.",
        body:
`## The families
- **Key-value** (Redis, DynamoDB): O(1) by key, no queries on values. Sessions, caches, feature flags, simple lookups.
- **Document** (MongoDB, DynamoDB, Postgres JSONB): nested JSON per key; flexible schema; good when data is read together as a unit. Weak at cross-document joins/transactions.
- **Wide-column** (Cassandra, HBase, Bigtable): rows with dynamic columns, partitioned by key, tuned for massive write throughput and time-series. You design tables *per query*, not per entity.
- **Graph** (Neo4j): nodes + edges; relationship-heavy queries (social, fraud, recommendations) that would be ugly multi-join SQL.

## The real trade-off
NoSQL buys horizontal scale and schema flexibility by **giving up** general-purpose queries, joins, and (often) strong multi-key transactions. You model around *known access patterns*; new query patterns can mean a data migration.

## Don't cargo-cult
A well-indexed Postgres handles a *lot* — including JSONB documents, arrays, full-text search, and (with partitioning) very large tables. Reach for NoSQL when you have a specific need SQL handles badly: extreme write throughput, simple massive-scale KV, or genuine graph traversal.

## Polyglot persistence
Mature systems use several: Postgres for core relational data, Redis for cache/sessions, a search index for text, object storage for blobs, a column store for analytics. The skill is matching each workload to the right store — and bounding the operational cost of running many.`,
        staff: "Every new datastore is a permanent operational tax — backups, monitoring, on-call expertise, another failure mode. 'Postgres until it genuinely hurts' is the right default, and a big part of the staff role is saying no to the third document database someone added because it was trendy. When you *do* add one, you own justifying the ongoing cost, not just the initial fit."
      },
      {
        id: "oltp-olap",
        title: "OLTP vs OLAP, Warehouses & Lakes",
        tl: "Serving traffic and answering analytical questions are opposite workloads — stop running them on the same box.",
        body:
`## Two different worlds
- **OLTP** (transactional): many tiny, low-latency reads/writes by key. Row-oriented (Postgres, MySQL). Your app's primary DB.
- **OLAP** (analytical): few huge queries scanning/aggregating millions of rows. **Column-oriented** (Snowflake, BigQuery, Redshift, ClickHouse, DuckDB) — storing columns together makes \`SUM(amount) WHERE ...\` read only the needed columns and compress brilliantly.

Running heavy analytics on your OLTP primary is a classic outage: one analyst's \`GROUP BY\` over the whole table starves production traffic.

## Moving data over (ETL/ELT)
- **ETL:** transform, then load. **ELT:** load raw, transform in the warehouse (modern default — storage is cheap, warehouses are powerful; tools like dbt).
- **CDC (Change Data Capture):** stream the DB's write-ahead log (Debezium) into the warehouse/lake in near-real-time — far better than nightly batch dumps.

## Warehouse vs Lake vs Lakehouse
- **Warehouse:** structured, schema-on-write, SQL, governed.
- **Data lake:** raw files (Parquet/ORC) in object storage, schema-on-read, cheap, any format.
- **Lakehouse** (Delta/Iceberg/Hudi): table formats that add ACID, schema, and time-travel on top of lake files — the converging modern pattern.

## Star schema
Analytics models data as **fact tables** (events/measures) + **dimension tables** (who/what/when) — denormalized for fast aggregation.`,
        staff: "The recurring fire is analytics quietly bolted onto the production database until it falls over at month-end reporting. The staff move is to draw the line early — CDC into a warehouse — so product and analytics scale independently. It's also where you mediate between data engineering and product teams who each think they own 'the data'."
      },
      {
        id: "redis",
        title: "Redis & In-Memory Data",
        tl: "A single-threaded in-memory data-structure server that's the swiss-army knife of low-latency systems.",
        body:
`## Why it's everywhere
RAM-speed (sub-ms), rich **data structures** (not just KV): strings, hashes, lists, sets, sorted sets, streams, bitmaps, HyperLogLog, geo. Single-threaded core → commands are atomic, no locks to reason about.

## Patterns it nails
- **Cache** (with TTL + eviction).
- **Session store** for stateless services.
- **Rate limiting** (atomic \`INCR\` + \`EXPIRE\`, or a Lua token bucket).
- **Leaderboards / ranking** (sorted sets, \`ZADD\`/\`ZRANGE\`).
- **Queues & streams** (lists, or **Redis Streams** with consumer groups).
- **Pub/Sub** (fan-out to WebSocket nodes — exactly your multi-node socket problem).
- **Distributed locks** (\`SET key val NX PX\`; for correctness-critical locks, understand Redlock's caveats — see Coordination).

## Operate it right
- **Persistence:** RDB (periodic snapshot) and/or AOF (append log). Redis can lose recent writes on crash — **treat it as a cache/ephemeral store unless you've consciously configured durability**, and even then don't make it your system of record.
- **Eviction policy** (\`maxmemory-policy\`): pick \`allkeys-lru\`/\`lfu\` for caches; \`noeviction\` errors on full memory.
- **Big keys / hot keys** stall the single thread — watch for one giant sorted set or a \`KEYS *\` in prod (use \`SCAN\`).
- **Cluster mode** shards across nodes by hash slot; multi-key ops must share a slot (hash tags).`,
        staff: "Redis fails predictably: someone treats it as a durable database, then a node restarts and data's gone; or one O(n) command on a huge key freezes the single thread and every dependent service times out. Your job is to set the guardrails — durability expectations, key-size limits, banned commands — before those lessons get learned in production."
      },
      {
        id: "search",
        title: "Search & Elasticsearch",
        tl: "Full-text relevance is a different problem than data storage; use an inverted index, not LIKE '%...%'.",
        body:
`## Why a search engine
\`LIKE '%term%'\` can't use an index, can't rank by relevance, and ignores language. Search engines (Elasticsearch/OpenSearch, or Postgres FTS for modest needs) build an **inverted index**: term → list of documents, enabling fast relevance-ranked full-text queries.

## Core concepts
- **Analysis:** text → tokens via tokenizer + filters (lowercase, stemming "running"→"run", stop-words, synonyms). Query and document must analyze consistently.
- **Relevance:** **BM25** scoring (term frequency × inverse document frequency, length-normalized). Boost fields, recency, popularity.
- **Inverted index** + columnar **doc values** for sort/aggregation. **Aggregations** make it a real analytics engine (facets, histograms).

## Architecture
Sharded + replicated across nodes; documents are JSON, schema is the **mapping** (define it — don't rely on dynamic mapping in prod). It's **near-real-time** (refresh interval ~1s), eventually consistent — *not* a primary store.

## The golden rule
**Elasticsearch is a derived index, not a source of truth.** Keep authoritative data in Postgres; sync to ES via CDC or an indexing pipeline so you can always rebuild the index from scratch.

## Modern twist
**Vector / semantic search** (kNN over embeddings) for "meaning" matches and RAG. Hybrid search (BM25 + vectors) is increasingly the default for relevance.`,
        staff: "The trap teams fall into is making the search cluster a system of record because 'the data's already there' — then an Elasticsearch upgrade or a bad reindex loses data permanently. Insist the index is always rebuildable from the authoritative store. Search relevance is also a product problem disguised as a technical one: the ranking *is* the UX."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "Go deep on the database you'll lean on most, then learn the shape of the alternatives.",
        body:
`## Read
- **Designing Data-Intensive Applications** — Kleppmann, Ch. 3 (storage engines), 5 (replication), 6 (partitioning), 7 (transactions). The definitive treatment.
- **Use The Index, Luke** (use-the-index-luke.com) — free, the clearest explanation of indexes and query planning anywhere.
- **PostgreSQL docs** — genuinely excellent; read the chapters on indexes, MVCC, and EXPLAIN.

## Do
- Take a slow query in any real app, run \`EXPLAIN (ANALYZE, BUFFERS)\`, add the right index, and measure the before/after. Repeat until plans are readable at a glance.
- Model one feature three ways (relational, document, wide-column) and feel where each gets awkward.

## Explore
- Spin up Postgres + Redis + a column store (DuckDB is zero-setup) and run the same analytical query on each.`,
        staff: "Deep, transferable database intuition is one of the highest-leverage things a staff engineer can have — nearly every scaling and correctness problem eventually bottoms out at the data layer. Be the person who actually reads the query plan."
      }
    ]
  },

  /* ============================================================ 3 */
  {
    id: "distributed",
    title: "Distributed Systems",
    icon: "🌐",
    summary: "What changes when 'the system' is many machines connected by an unreliable network that can lie to you.",
    topics: [
      {
        id: "cap",
        title: "CAP, PACELC & Consistency Models",
        tl: "When the network partitions you must choose consistency or availability; the rest of the time you trade consistency for latency.",
        body:
`## CAP, stated correctly
In a network **partition (P)**, a distributed store must choose: **Consistency** (every read sees the latest write, or errors) or **Availability** (every request gets an answer, possibly stale). You can't have both *during a partition*. Partitions are not optional — networks fail — so the real choice is **CP vs AP**.
- **CP** (e.g. a single-leader RDBMS, etcd/ZooKeeper): refuse writes on the minority side rather than diverge. Correct, but unavailable during the partition.
- **AP** (e.g. Dynamo/Cassandra default): keep serving, reconcile later. Available, but you can read stale/conflicting data.

## PACELC (the more useful version)
**If Partition → A or C; Else (normal operation) → Latency or Consistency.** Even with no partition, strong consistency costs round-trips (coordination/quorums). Most "eventually consistent" systems are really choosing **low latency** in the common case.

## Consistency models (a spectrum, not a binary)
- **Strong / linearizable:** behaves like one copy; reads see the latest write. Expensive.
- **Sequential / causal:** operations respect cause-and-effect (you see a reply only after its parent). Often "good enough" and cheaper.
- **Read-your-writes / monotonic reads:** session guarantees that fix the most user-visible anomalies.
- **Eventual:** converges *if writes stop*. Cheapest, weakest.`,
        staff: "CAP is misquoted in every design review. Your value is reframing it as PACELC and pushing the conversation to *which specific consistency guarantee this feature needs* — a 'like' count can be eventually consistent; an account balance can't. Most systems over-buy consistency (and pay in latency) for data that never needed it."
      },
      {
        id: "consensus",
        title: "Consensus & Replication (Raft)",
        tl: "Getting unreliable machines to agree on one value is the foundation under every coordination service.",
        body:
`## The problem
Multiple nodes must agree on a single value/order of operations even though nodes crash and messages drop or reorder. This is **consensus**, and it underlies leader election, distributed locks, config stores, and replicated state machines.

## Raft (the one to actually understand)
Designed for understandability (vs Paxos). Core ideas:
- **Leader election:** nodes are follower/candidate/leader. A randomized election **timeout** triggers a candidate to request votes; a **majority** elects a leader for a **term**.
- **Log replication:** all writes go to the leader, which appends to its log and replicates to followers. An entry is **committed** once a majority has it; then it's applied to the state machine.
- **Safety via majority quorum:** any two majorities overlap, so a new leader always has all committed entries. This is why these systems use **odd cluster sizes** (3, 5) and tolerate ⌊N/2⌋ failures.

## Where you meet it
**etcd, Consul, ZooKeeper** (Kubernetes' control plane, service discovery, leader election, distributed config) all run consensus internally. You rarely implement it — you *use* it and must understand its cost.

## The cost
Every committed write needs a majority round-trip → latency, and the cluster **loses availability if it can't form a quorum** (lose 2 of 3 → read-only/down). Don't put consensus on the hot path of high-throughput writes; use it for low-volume coordination (leader election, config, locks).`,
        staff: "You won't write Raft, but you'll decide what runs *on top of* a consensus system — and the failure you'll debug is someone routing high-frequency writes through etcd and melting it. The mental model to internalize and teach: consensus is for low-throughput coordination, and quorum loss means the whole thing stops. Build for that stop."
      },
      {
        id: "time-order",
        title: "Time, Clocks & Ordering",
        tl: "Wall-clock time is a lie across machines; you order events by causality, not by timestamps.",
        body:
`## Why physical clocks fail you
Server clocks drift and are corrected by NTP, so they jump forward *and backward*. You cannot reliably say event A happened before B across two machines by comparing wall-clock timestamps. **Last-write-wins by timestamp silently loses data** when clocks disagree.

## Logical clocks
- **Lamport timestamps:** a counter per node, bumped on each event and on message receive (\`max(local, received)+1\`). Gives a *total order* consistent with causality: if A→B then \`L(A)<L(B)\`. But \`L(A)<L(B)\` doesn't prove causality (could be concurrent).
- **Vector clocks:** a vector of counters (one per node). Can *detect* concurrency — tell whether two events are causally ordered or genuinely concurrent (a conflict to resolve). Used in Dynamo-style systems.

## Hybrid Logical Clocks (HLC)
Combine physical time (so timestamps are human-meaningful and roughly sortable) with a logical component (so causality is preserved despite drift). Used by CockroachDB, YugabyteDB.

## Special case: TrueTime
Google Spanner uses GPS+atomic clocks to bound clock uncertainty, then **waits out the uncertainty** to give globally-consistent commit timestamps — buying strong external consistency with hardware.

## Practical takeaways
- Don't order distributed events by \`now()\`.
- For "happened-before" logic use logical clocks or a single sequencer.
- For LWW conflict resolution, know you're accepting silent data loss.`,
        staff: "This is the subtle bug class that makes you look prescient: 'the events are out of order' or 'we lost a write' traced back to clock skew and timestamp-based ordering. Knowing that physical clocks can't order distributed events — and what to use instead — is exactly the kind of distributed-systems judgment that distinguishes staff-level review comments."
      },
      {
        id: "idempotency-delivery",
        title: "Delivery Guarantees & Idempotency",
        tl: "'Exactly-once delivery' is mostly a myth; you get it by making at-least-once delivery meet idempotent processing.",
        body:
`## The three guarantees
- **At-most-once:** send and forget. Fast, may lose messages. Fine for metrics/heartbeats.
- **At-least-once:** retry until acknowledged. Never lose a message, but **duplicates happen** (the ack got lost, the consumer crashed after processing but before committing). The pragmatic default.
- **Exactly-once *delivery*:** not achievable over an unreliable network in general (two-generals problem). What systems actually offer is **exactly-once *processing*** — at-least-once delivery + dedupe.

## How you get effective exactly-once
1. **Idempotent operations:** processing the same message twice yields the same result. \`SET balance=100\` is idempotent; \`balance += 10\` is not.
2. **Deduplication:** every message carries a unique ID; the consumer records processed IDs and skips repeats (a dedupe table, or a bloom filter for scale).
3. **Idempotency keys** on the producer side so retries don't create duplicate work upstream.
4. **Transactional outbox** (next topic) so "do the work" and "mark it done" commit atomically.

## Kafka's "exactly-once"
Real but scoped: it's exactly-once *within Kafka* (idempotent producer + transactions tying consume-process-produce into one atomic step). The moment you write to an external system (email, payment), you're back to needing idempotency there.`,
        staff: "When a team says 'we need exactly-once,' the staff response is to reframe: you need idempotent processing, and here's the unique key and dedupe strategy to get it. Chasing true exactly-once delivery is a tar pit; making handlers safe to retry is a tractable, well-understood pattern — and it's the difference between a clean retry and a duplicate payment."
      },
      {
        id: "distributed-txn",
        title: "Distributed Transactions: Saga, 2PC, Outbox",
        tl: "You can't get a clean ACID transaction across services; you choreograph compensations instead.",
        body:
`## The problem
"Charge the card AND reserve inventory AND create the order" spans services/databases. There's no shared transaction. Partial failure leaves the system inconsistent.

## Two-Phase Commit (2PC)
A coordinator asks all participants to **prepare** (vote yes/lock), then **commit** if all agreed. Gives atomicity but: it's **blocking** (if the coordinator dies after prepare, participants hold locks indefinitely), it kills availability and latency, and it doesn't scale. Avoid for service-to-service; mostly seen inside a single distributed database.

## Saga (the practical pattern)
Break the transaction into **local transactions**, each with a **compensating action** that undoes it. If step 3 fails, run compensations for steps 2 and 1 (refund, release inventory).
- **Choreography:** each service emits events that trigger the next. Decentralized, but the flow is implicit and hard to trace.
- **Orchestration:** a central orchestrator (a state machine — Temporal, AWS Step Functions, Camunda) drives the steps. Explicit, observable, easier to reason about. Usually preferred at scale.

## Reality checks
- Sagas are **eventually consistent**, not atomic — there's a window where inventory is reserved but the order isn't confirmed. The product must tolerate it (or hide it with "pending" states).
- Compensations aren't perfect rollbacks (you can refund money but can't un-send an email — design for that).
- Every step must be **idempotent** (sagas retry).

## Outbox
To reliably emit the events a saga needs: write the business change and an "event to publish" row in the **same local transaction**, then a relay publishes the outbox rows. No lost or phantom events.`,
        staff: "The recurring pattern: a team wants a distributed transaction and reaches for 2PC, locking themselves into a blocking, fragile design. The staff move is to push them to a saga *and force the hard conversation* — what does the system look like in the inconsistent window, and what does each compensation actually do? Those answers are product decisions, and they're the real work."
      },
      {
        id: "coordination",
        title: "Coordination: Leader Election & Distributed Locks",
        tl: "Sometimes exactly one node must act; getting that guarantee right is harder than it looks.",
        body:
`## When you need it
- **Leader election:** one node owns a job (a scheduler, a partition's writer, a singleton consumer) to avoid duplicate work.
- **Distributed lock / mutex:** mutual exclusion across machines (only one worker processes account #42 at a time).

## The naive lock is broken
\`SET lock NX PX 30000\` in Redis seems fine until: the holder pauses (GC, VM freeze) past the TTL, the lock expires, *another* node grabs it, and now **two nodes think they hold it**. Classic correctness bug.

## Doing it right
- **Use a real coordination service** (etcd, ZooKeeper, Consul) built on consensus, with **sessions/leases** and **ephemeral nodes** that auto-release when a node dies. They handle the hard parts.
- **Fencing tokens:** the lock service hands out a monotonically increasing token with each grant; the protected resource rejects any write with a stale token. This is what makes a lock *actually* safe against a paused holder — Redlock alone doesn't give you this.
- **Leases, not locks:** time-bounded ownership that must be renewed; if you can't renew, you must stop acting as leader.

## Cheaper alternatives (prefer these)
- **Partition the work** so each item maps to one owner by hashing — no lock needed (Kafka consumer groups do exactly this).
- **Make the operation idempotent** so duplicate execution is harmless and you don't need exclusivity at all.
- **Optimistic concurrency** (compare-and-set on a version) instead of a held lock.`,
        staff: "Hand-rolled distributed locks are one of the most common sources of subtle data corruption — they 'work' in testing and fail under a GC pause in prod. The staff instincts: first ask whether the work can be partitioned or made idempotent so no lock is needed; and if a lock is truly required, insist on fencing tokens. 'We'll use a Redis lock' should trigger a design review."
      },
      {
        id: "failure",
        title: "Designing for Failure",
        tl: "In a distributed system everything fails partially, all the time; resilient systems assume it by default.",
        body:
`## The fallacies of distributed computing
The network is *not* reliable, latency is *not* zero, bandwidth is *not* infinite, the network is *not* secure, topology *changes*, there's *not* one admin, transport cost is *not* zero, the network is *not* homogeneous. Every distributed bug is someone forgetting one of these.

## Partial failure is the default
A call can succeed, fail, or — worst — **time out with unknown outcome** (did it happen?). This is why idempotency and retries are everywhere. One slow dependency can exhaust your thread/connection pool and take *you* down — **cascading failure**.

## The resilience toolkit (also see Reliability module)
- **Timeouts** on every network call — no unbounded waits. A missing timeout is a latent outage.
- **Retries with exponential backoff + jitter** — but only for idempotent ops, and with a budget (retry storms cause the outage they're reacting to).
- **Circuit breakers** — stop calling a failing dependency, fail fast, give it room to recover.
- **Bulkheads** — isolate resource pools so one failing dependency can't consume all threads/connections.
- **Load shedding** — drop excess requests early (return 503) instead of collapsing; protect the core.
- **Graceful degradation** — serve a stale cache or a reduced feature instead of an error (show the page without the recommendation widget).

## Test failure on purpose
Inject latency, kill nodes, drop packets (**chaos engineering**) so you discover these in daylight, not at 3am.`,
        staff: "The single most valuable habit you can spread across an org: every network call gets a timeout, and every retry has backoff + jitter + a budget. Missing timeouts and naive retries cause a huge share of real outages — the dependency hiccups, retries pile on, and the hiccup becomes an outage. Make 'where's the timeout and the circuit breaker?' a reflex in every review."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "Distributed systems reward reading the foundational material slowly — there are no shortcuts here.",
        body:
`## Read
- **Designing Data-Intensive Applications** — Kleppmann, Part II (Ch. 8 'The Trouble with Distributed Systems', 9 'Consistency and Consensus') is the best accessible treatment in print.
- **The Raft paper** ("In Search of an Understandable Consensus Algorithm") — genuinely readable; pair with the **raft.github.io** visualization.
- **Jepsen analyses** (jepsen.io) — Kyle Kingsbury breaks real databases' consistency claims; humbling and educational.

## Watch / Do
- **"Distributed Systems" lecture series** — Martin Kleppmann (Cambridge), free on YouTube.
- Play with the Raft visualization until leader election and log replication are intuitive.
- Read a real postmortem (AWS, Cloudflare, GitHub publish them) and map each cause to a concept here.

## Mindset
- "What happens during a network partition?" should become an instinctive question for every design.`,
        staff: "This is the module that most separates senior from staff. You don't need to implement consensus — you need the instinct to ask 'what happens when this message is lost, delayed, or duplicated?' about every arrow in an architecture diagram. Cultivate that reflex; it's what gets you invited to the hard design reviews."
      }
    ]
  },

  /* ============================================================ 4 */
  {
    id: "async",
    title: "Async & Event-Driven Architecture",
    icon: "📨",
    summary: "Decoupling services in time with queues and logs — the backbone of systems that scale and survive spikes.",
    topics: [
      {
        id: "queues",
        title: "Message Queues & Pub/Sub",
        tl: "Put a buffer between producers and consumers so they can fail, scale, and spike independently.",
        body:
`## Why async
Synchronous calls couple availability (if B is down, A fails) and throughput (A waits for B). A queue **decouples** them: the producer drops a message and moves on; the consumer processes at its own pace. You get **buffering** (absorb spikes), **leveling** (smooth load), **resilience** (consumer down ≠ data lost), and independent scaling.

## Two shapes
- **Queue (point-to-point):** each message goes to **one** consumer in a group. Work distribution. (SQS, RabbitMQ.) Scale consumers to drain faster.
- **Pub/Sub (topic, fan-out):** each message goes to **every** subscriber. Event broadcasting. (SNS, Google Pub/Sub, Kafka topics.)

## Delivery semantics
At-least-once is the norm → **consumers must be idempotent** (you've seen why). Messages have an **ack**: processed-and-acked = removed; crash before ack = redelivered. A **visibility timeout** hides an in-flight message so two workers don't grab it.

## Ordering
Most queues don't guarantee global order; many offer **per-key ordering** (SQS FIFO, Kafka partitions). If you need order, you need a partition key and you give up some parallelism.

## Operational concerns
- **Backlog / consumer lag** is the key metric — rising lag means consumers can't keep up.
- **Poison messages** (always fail) must go to a **dead-letter queue** or they block progress / loop forever.
- **Backpressure:** what happens when the queue fills? (covered separately).`,
        staff: "Adding a queue feels free but it converts a synchronous bug ('it errored') into an asynchronous one ('it silently didn't happen, three hours later'). The staff contribution is insisting on the operational scaffolding *with* the queue — consumer-lag alerts, DLQs, idempotent handlers, replay tooling — not bolted on after the first lost-message incident."
      },
      {
        id: "kafka",
        title: "Kafka & Log-Based Streaming",
        tl: "A distributed, durable, replayable append-only log — not just a queue, but the system's event backbone.",
        body:
`## The core idea
Kafka is a **distributed commit log**. Producers append events to a **topic**; the topic is split into **partitions** (the unit of parallelism and ordering); events are **durable** (replicated, retained for days/weeks/forever), and consumers track their own **offset** — so they can **replay** history, and multiple independent consumers can read the same stream.

This is the key difference from a traditional queue: messages aren't deleted when consumed. The log is the source of truth you can re-read.

## Mechanics
- **Partitions** give ordering *within* a partition (by key) and parallelism *across* them. Choose the **partition key** to co-locate related events (e.g. by \`user_id\`) — same trade-offs as sharding (hot partitions are real).
- **Consumer groups:** partitions are divided among consumers in a group; add consumers up to the partition count to scale. Each group has independent offsets.
- **Retention:** by time/size, or **log compaction** (keep only the latest value per key — turns a topic into a changelog/snapshot).
- **Replication factor** + in-sync replicas for durability; \`acks=all\` for no data loss.

## What it's for
Event sourcing, CDC pipelines, stream processing, decoupling microservices, metrics/log ingestion, and as the integration backbone where many systems publish/subscribe to shared event streams.

## Costs
Operationally heavy (though managed options — Confluent, MSK, Redpanda — help). Overkill for simple task queues; reach for it when you need durability, replay, high throughput, or multiple consumers of one stream.`,
        staff: "Kafka often becomes the central nervous system of an architecture — which makes its topic design and schema governance a staff-level concern. A poorly chosen partition key or an unversioned schema becomes load-bearing across a dozen teams and nearly impossible to change. Get the contracts right early; that's worth more than any tuning."
      },
      {
        id: "event-sourcing",
        title: "Event Sourcing & CQRS",
        tl: "Store the sequence of changes, not just the current state — then derive any view you need from it.",
        body:
`## Event sourcing
Instead of storing current state and mutating it, store an **append-only log of events** (\`AccountOpened\`, \`MoneyDeposited\`, \`MoneyWithdrawn\`). Current state is a **fold** over the events. Benefits:
- **Full audit log** for free (you never lose history — huge for finance, compliance).
- **Time travel / replay:** reconstruct state at any past point; rebuild read models by replaying.
- **Temporal queries:** answer questions you didn't know you'd ask, retroactively.

Costs: **events are immutable and forever** (you can never "fix" one — you append a correction); schema evolution of old events is painful; and reconstructing state from millions of events needs **snapshots**. It's a serious commitment, not a default.

## CQRS (Command Query Responsibility Segregation)
Separate the **write model** (commands that validate and produce events) from one or more **read models** (denormalized projections optimized per query). They can use different stores and scale independently. Often paired with event sourcing (events update the read models) but usable on its own.

## The honest take
Powerful for the *right* domains — financial ledgers, audit-critical workflows, complex domains with rich history. **Massively over-applied** by teams who add the complexity for CRUD that a single table would serve. The eventual consistency between write and read models also surprises people ("I saved it but the list doesn't show it yet").`,
        staff: "Event sourcing is a poster child for accidental complexity — adopted because it's intellectually appealing, then it makes simple changes hard and onboarding brutal. The staff judgment is to reserve it for domains that genuinely need an immutable history (money, audit, compliance) and to push back firmly everywhere else. 'A Postgres table with an audit log column' solves 80% of the stated need."
      },
      {
        id: "stream-processing",
        title: "Stream Processing",
        tl: "Compute over unbounded data continuously instead of in nightly batches; the hard part is time and state.",
        body:
`## Batch vs stream
**Batch** processes a bounded dataset on a schedule (last night's data). **Stream** processes events continuously as they arrive — fraud detection, real-time metrics, live recommendations, alerting. The "Kappa" view: treat everything as a stream and batch is just a bounded special case.

## The hard parts
- **Windowing:** you aggregate over windows of time — **tumbling** (fixed, non-overlapping), **sliding** (overlapping), **session** (gap-based). "Count events per 5-minute window."
- **Event time vs processing time:** events arrive late and out of order. Do you bucket by when it *happened* (event time — correct but needs waiting) or when you *saw* it (processing time — simple but wrong under delay)?
- **Watermarks:** a heuristic for "we've probably seen all events up to time T" so a window can close. Late events after the watermark need a policy (drop, or update).
- **Stateful processing:** joins, aggregations, dedupe all need state that must be **checkpointed** to survive failures (exactly-once via checkpointing + idempotent sinks).

## The tools
- **Kafka Streams / ksqlDB** — library/SQL on top of Kafka, lightweight.
- **Apache Flink** — the powerful, true-streaming, stateful engine (event-time, exactly-once) — current heavyweight.
- **Spark Structured Streaming** — micro-batch, great if you're already in Spark.
- Cloud: Kinesis Data Analytics, Dataflow (Apache Beam).`,
        staff: "Stream processing is where teams underestimate operational complexity by an order of magnitude — stateful streaming jobs, watermarks, and exactly-once sinks are genuinely hard to run. The staff filter: does this *need* real-time, or is a micro-batch every few minutes (vastly simpler) actually fine? Most 'real-time' requirements are 'within a few minutes' in disguise."
      },
      {
        id: "backpressure",
        title: "Backpressure & Flow Control",
        tl: "When producers outrun consumers, something has to give — decide what, on purpose.",
        body:
`## The problem
A fast producer + slow consumer means data piles up. Unbounded buffering → memory exhaustion → crash. **Backpressure** is the mechanism by which a slow consumer signals "slow down" up the chain. Ignoring it is how systems fall over under load.

## Strategies (pick deliberately)
- **Buffer** (bounded): absorb short bursts. Must be bounded or you OOM. Sets a limit, then forces one of the below.
- **Block / pause:** stop the producer until the consumer catches up (TCP does this natively; reactive streams do it explicitly). Good when the producer can wait.
- **Drop / shed:** discard messages — newest, oldest, or sampled. Right for telemetry where freshness > completeness. **Load shedding** at the front door (return 503) protects the core.
- **Scale consumers:** autoscale on queue depth/lag to add throughput. The real fix when load is sustained, not spiky.

## Where it shows up
- **HTTP / RPC:** bounded connection & thread pools, request timeouts, 503 with \`Retry-After\`.
- **Queues:** the buffer *is* the queue; but you still need a policy when it's full and a cap on retained backlog.
- **Streaming / reactive:** explicit demand signaling (Reactive Streams, gRPC flow control, Node.js stream \`.pause()\`/\`drain\`).
- **WebSockets:** a slow client's send buffer grows — you must cap it and disconnect, or one slow consumer leaks memory on your server.

## The anti-pattern
An **unbounded queue** "to be safe" just moves the failure: instead of rejecting load you accept it all, latency climbs to minutes, and you fall over later *and* harder.`,
        staff: "Backpressure is invisible until the load test (or the launch) — then the unbounded buffer becomes an OOM and a cascading outage. The staff habit is to ask of every pipeline: 'where's the bound, and what happens when we hit it?' A system that sheds load gracefully under overload beats one that tries to accept everything and dies."
      },
      {
        id: "patterns",
        title: "Outbox, DLQ & Reliable Messaging",
        tl: "The small patterns that turn 'usually delivers' into 'never silently loses or duplicates'.",
        body:
`## The dual-write problem
You update the DB *and* publish an event. If you do them separately, a crash between them means either a lost event (DB updated, no event) or a phantom (event sent, DB rolled back). You can't wrap a DB and a broker in one transaction.

## Transactional Outbox
Write the business change **and** an \`outbox\` row in the **same DB transaction**. A separate **relay/publisher** reads new outbox rows (poll, or tail the WAL via CDC/Debezium) and publishes them, marking them sent. Atomicity solved: if the transaction commits, the event *will* eventually publish; if it rolls back, no event. Consumers dedupe on the event ID (at-least-once).

## Inbox / dedupe
The mirror image on the consumer: record processed message IDs (an \`inbox\` table) so reprocessing a redelivered message is a no-op. Together, outbox + inbox + idempotency give you effective exactly-once across the boundary.

## Dead-Letter Queues
Messages that fail repeatedly (poison messages — bad data, a bug) shouldn't block the queue or retry forever. After N attempts, route them to a **DLQ** for inspection/replay. Always:
- **Alert** on DLQ depth > 0 (it means something's broken).
- Capture the **error + original message** for debugging.
- Have a **replay path** to reprocess after a fix.

## Retries done right
Exponential backoff + jitter, a max attempt count, and idempotent handlers. Distinguish **retryable** (timeout, 503) from **non-retryable** (validation error → straight to DLQ, don't waste attempts).`,
        staff: "These patterns are unglamorous and exactly what separates a messaging system that's debuggable at 3am from one that loses money silently. Establishing outbox + DLQ + idempotent consumers as the *standard* template — so every team isn't rediscovering the dual-write problem the hard way — is high-leverage platform work that pays off for years."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "Build a small event-driven flow end-to-end; the patterns only click once you've operated one.",
        body:
`## Read
- **Designing Data-Intensive Applications** — Kleppmann, Ch. 11 (Stream Processing) — the conceptual backbone.
- **Enterprise Integration Patterns** — Hohpe & Woolf — the canonical catalog (outbox, DLQ, routing, etc.); dated UML but timeless ideas. The summaries at enterpriseintegrationpatterns.com are free.
- **Kafka: The Definitive Guide** (free from Confluent) — if you'll use Kafka.

## Do
- Build a tiny pipeline: producer → Kafka/Redis Streams/SQS → idempotent consumer → DLQ on failure. Kill the consumer mid-process and watch redelivery; send a poison message and watch it land in the DLQ.
- Implement the transactional outbox once by hand — it makes the dual-write problem viscerally clear.

## Watch
- Martin Kleppmann, "Turning the database inside out" — reframes streams, logs, and materialized views.`,
        staff: "Event-driven architecture is a power tool that trades synchronous simplicity for asynchronous resilience — and asynchronous *debugging difficulty*. Earn the patterns by operating a real pipeline (including its failures) before you advocate adopting them org-wide."
      }
    ]
  },

  /* ============================================================ 5 */
  {
    id: "reliability",
    title: "Reliability & Operations (SRE)",
    icon: "🛡️",
    summary: "Running systems in production: knowing when they're healthy, keeping them up, and learning when they're not.",
    topics: [
      {
        id: "observability",
        title: "Observability: Logs, Metrics, Traces",
        tl: "You can't fix what you can't see; the three pillars let you ask new questions of a live system.",
        body:
`## Monitoring vs observability
**Monitoring** = watching known failure modes (CPU, error rate) — answers questions you predicted. **Observability** = being able to ask *new* questions about *unknown* failures from the outside, without shipping new code. Modern systems fail in ways you didn't predict, so you instrument for explorability.

## The three pillars
- **Logs:** discrete, timestamped events. Make them **structured** (JSON, key-value) so they're queryable, not regex-grepped. Include a **correlation/request ID** to stitch a request across services. Beware cost & volume — sample, don't log everything.
- **Metrics:** numeric time series, cheap and aggregatable. **RED** for services (Rate, Errors, Duration) and **USE** for resources (Utilization, Saturation, Errors). Use **histograms** for latency so you can compute **p95/p99** — never average latency (it hides the tail users feel). Prometheus + Grafana is the standard OSS stack.
- **Traces:** follow one request across services with timing per hop (spans). Reveals *where* latency and errors come from in a distributed call graph. **OpenTelemetry** is the vendor-neutral standard — instrument once, export anywhere.

## Tie it together
A request ID that flows through logs, metrics exemplars, and traces lets you jump from "p99 spiked" → the slow trace → the error log → the cause. **Cardinality** is the cost lever: high-cardinality labels (user_id on metrics) explode storage — put those in traces/logs, not metric labels.`,
        staff: "Observability is the difference between a 20-minute incident and a 3-hour one. The staff investment is upstream: standardize structured logging, RED/USE metrics, trace propagation, and request IDs as a *platform default* so every new service is debuggable on day one — rather than each team bolting it on after their first painful outage. You're buying down future incident time."
      },
      {
        id: "slo",
        title: "SLIs, SLOs & Error Budgets",
        tl: "Define 'reliable enough' as a number, then spend the gap between that and 100% on shipping features.",
        body:
`## The definitions
- **SLI (Indicator):** a measured quality of service — e.g. *proportion of requests served < 300ms and 2xx* over a window. Pick SLIs that reflect **user experience**, not machine internals.
- **SLO (Objective):** the target for an SLI — e.g. *99.9% of requests succeed under 300ms over 28 days*. Internal goal, chosen deliberately.
- **SLA (Agreement):** a contractual SLO with penalties. Your SLOs should be **stricter** than your SLAs so you breach the internal one first and react.

## Error budget — the key idea
\`100% − SLO\` is your **error budget**. 99.9% over 30 days ≈ **43 minutes** of allowed downtime. This budget is a *currency*:
- Budget remaining → ship faster, take risks, do that scary migration.
- Budget exhausted → freeze features, focus on reliability.

It turns "how reliable should we be?" from an argument into a data-driven policy, and it aligns dev and ops: 100% is the wrong target (impossibly expensive, and users can't tell 99.99% from 100%). The budget *is permission to fail a little* in exchange for velocity.

## Doing it well
- **Burn-rate alerts:** alert when you're consuming budget too fast (e.g. 2% of monthly budget in 1 hour), not on every blip. This cuts alert fatigue dramatically.
- Choose **few, meaningful SLOs** per service. Measure from the user's vantage point (client-side or load balancer), not deep internals.`,
        staff: "Error budgets are a *political* tool as much as a technical one — they give engineering a principled, quantified way to say 'we must slow features and pay down reliability' to product leadership, backed by data instead of vibes. Introducing SLOs and getting leadership to respect the budget is exactly the kind of cross-functional change staff engineers drive."
      },
      {
        id: "resilience",
        title: "Resilience Patterns",
        tl: "Assume dependencies will fail and build the system to bend instead of break.",
        body:
`## The core patterns (reprised operationally)
- **Timeouts:** every external call has one. A missing timeout means a stuck dependency exhausts your threads and takes you down. Set them based on real latency distributions (p99 × small factor), not guesses.
- **Retries:** only for idempotent/transient failures, with **exponential backoff + jitter** and a **retry budget**. Naive retries cause **retry storms** that amplify an outage. Don't retry 4xx.
- **Circuit breaker:** track failure rate to a dependency; when it crosses a threshold, **open** (fail fast, don't even try) for a cooldown, then **half-open** to test recovery. Stops cascading failure and gives the dependency room to heal.
- **Bulkhead:** separate resource pools per dependency so one slow downstream can't consume *all* your connections/threads. (The name is from ship compartments.)
- **Fallback / graceful degradation:** when a dependency is down, return a default, a cached value, or a reduced feature instead of an error. The recommendations service is down? Render the page without recommendations.
- **Load shedding:** under overload, drop low-priority requests early (return 503) to protect the core. Better to serve 90% well than 100% badly.

## Putting it together
A robust client call = timeout + bounded retries (backoff+jitter) + circuit breaker + bulkhead + fallback. Service meshes (Istio/Linkerd) or libraries (resilience4j, Polly) provide these so teams don't hand-roll them inconsistently.`,
        staff: "The biggest outages are usually small failures *amplified* by missing or misconfigured resilience controls — a dependency slows down, retries pile on, pools exhaust, and it cascades. Driving consistent resilience defaults (ideally at the mesh/library layer so it's not per-team guesswork) prevents the entire class. 'What's the timeout, retry policy, and fallback?' is your standard review question."
      },
      {
        id: "incidents",
        title: "Incident Response & Blameless Postmortems",
        tl: "Outages are inevitable; what separates teams is how fast they recover and how much they learn.",
        body:
`## During an incident
- **Roles:** an **Incident Commander** (coordinates, decides — *not* hands-on-keyboard), comms lead, and ops/responders. Clear roles prevent chaos and duplicated effort.
- **Mitigate before diagnose:** stop the bleeding first — roll back, fail over, shed load, flip a feature flag. Root cause can wait; users can't. The fastest mitigation is usually "undo the most recent change."
- **Communicate:** a single source of truth (incident channel + status page), regular updates even when there's no news. Silence breeds escalation.
- **Severity levels** (SEV1–4) to calibrate response and who gets paged.

## After: the postmortem
- **Blameless:** focus on *systems and conditions*, not individuals. People act reasonably given the information and tools they had; if a human 'error' took the site down, the *system* let them. Blame kills the honesty that makes postmortems useful.
- **Timeline → contributing factors → action items.** Look for the *systemic* causes ("why was a single bad deploy able to take down all regions?"), not just the trigger.
- **Action items must be owned and tracked**, or the same incident recurs. A postmortem with no completed follow-ups is theater.
- Ask **"5 whys"** but expect *multiple* contributing causes — real outages are rarely one root cause.

## The culture
Reward surfacing problems. Run **GameDays / chaos drills** to practice. Track MTTR (recover) more than MTBF (prevent) — you can't prevent everything, so optimize recovery.`,
        staff: "Staff engineers set the *tone* of incident culture more than any process doc. If you visibly treat your own mistakes as system-improvement opportunities and refuse to let postmortems become blame sessions, the org learns it's safe to be honest — which is the only way real learning happens. The postmortem's value is entirely in the owned, completed action items; chase those, not the writeup."
      },
      {
        id: "capacity",
        title: "Capacity Planning & Load Testing",
        tl: "Know your system's breaking point before your users find it for you.",
        body:
`## The questions
How much traffic can we serve? Where's the bottleneck? What's our headroom for the launch / Black Friday / the viral moment? Answering by guessing is how launches fail.

## Load testing types
- **Load test:** expected peak — does it hold SLOs?
- **Stress test:** push past peak to find the **breaking point** and see *how* it breaks (graceful 503s? or cascading collapse?).
- **Soak test:** sustained load over hours/days — surfaces memory leaks, connection-pool exhaustion, log-disk fill.
- **Spike test:** sudden surge — does autoscaling react in time? (It usually lags.)

Tools: k6, Gatling, Locust, JMeter. Test against a **production-like** environment with realistic data volumes — a load test on an empty database lies.

## Finding the bottleneck
Watch **utilization & saturation** (USE) as you ramp: CPU, memory, DB connections, thread pools, queue depth, network. The first resource to saturate is your bottleneck — often the database connection pool or a downstream dependency, not raw CPU. **Little's Law** (\`concurrency = throughput × latency\`) connects them: if latency rises, in-flight requests pile up and pools exhaust.

## Capacity model
Per-instance throughput at acceptable latency → instances needed for peak → + headroom (often 2×) for failover and spikes. **Autoscaling** handles variation, but know your **scale-up lag** (new instances take minutes; sudden spikes need pre-warming or buffer capacity) and your hard floors (DB connections don't autoscale).`,
        staff: "The failures that damage trust most are the predictable ones — the big launch that melts under load you could have tested for. Pushing the org to load-test *before* high-stakes events, and to know the breaking point and the bottleneck in advance, is a classic staff save. Bonus: most real bottlenecks are the database or a connection pool, not CPU — knowing that focuses everyone's effort."
      },
      {
        id: "deploys",
        title: "Safe Deploys & Progressive Delivery",
        tl: "Most outages are caused by a change; make changing safe, gradual, and instantly reversible.",
        body:
`## The premise
The leading cause of incidents is **a deploy**. So the highest-leverage reliability work is making deploys safe rather than rare — high deploy frequency with low change-failure rate (the DORA metrics) correlates with *more* reliability, not less, because small changes are easier to reason about and roll back.

## Deployment strategies
- **Rolling:** replace instances gradually. Simple default; both versions run together briefly (so changes must be backward compatible).
- **Blue-green:** stand up the new version (green) alongside old (blue), flip traffic at the LB, keep blue warm for instant rollback. Costs 2× capacity briefly.
- **Canary:** route a small % (1% → 5% → 25% → 100%) to the new version, **watch metrics/SLOs at each step**, auto-rollback on regression. The gold standard — limits blast radius to a fraction of users.

## Decouple deploy from release
**Feature flags** let you ship code dark and turn features on independently — for a % of users, specific cohorts, or instant kill-switch. Deploy ≠ release. This also enables trunk-based development and A/B testing. (Watch flag debt: stale flags become a config minefield — clean them up.)

## The safety net
- **Backward-compatible changes** (especially DB migrations — expand/contract: add column → deploy code that writes both → backfill → switch reads → drop old, never a breaking change in one step).
- **Automated rollback** triggered by SLO/error-budget burn.
- **Health checks + readiness gates** so traffic only hits ready instances.`,
        staff: "Counterintuitively, the path to reliability is deploying *more* often in *smaller* increments with great automation — not freezing changes. Championing canary deploys, feature flags, and especially expand/contract database migrations (the source of so many self-inflicted outages) is core staff influence work. 'How do we roll this back in 30 seconds?' should be answerable before every risky change."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "Google wrote the books on this; read them, then practice on real incidents.",
        body:
`## Read (all free online)
- **Google SRE Book** & **SRE Workbook** (sre.google/books) — the canonical texts on SLOs, error budgets, incident response, and toil. Read the SLO and postmortem chapters first.
- **Accelerate** — Forsgren/Humble/Kim — the research linking deploy frequency, lead time, MTTR, and change-failure rate (DORA) to performance. Short and evidence-based.

## Do
- Define an SLI/SLO for a service you know and compute its error budget. Notice how it reframes "how reliable should this be?"
- Write a blameless postmortem for a past incident (even a small one). Practice finding systemic causes, not a person to blame.
- Run a load test (k6 is easy) and find the first resource to saturate.

## Practice
- Volunteer for on-call and incident-commander rotations — there's no substitute for the real thing.`,
        staff: "Operational maturity is often what gets you *noticed* for staff: the engineer who's calm in incidents, asks the systemic questions in postmortems, and quietly raises the whole team's reliability bar. This module is less about new facts and more about habits you model for others."
      }
    ]
  },

  /* ============================================================ 6 */
  {
    id: "infra",
    title: "Infrastructure & Cloud",
    icon: "☁️",
    summary: "The platform your code runs on — containers, orchestration, cloud primitives, and the network underneath it all.",
    topics: [
      {
        id: "containers",
        title: "Containers & Docker",
        tl: "Package the app with its environment so 'works on my machine' becomes 'works everywhere'.",
        body:
`## What a container actually is
**Not a VM.** A container is a *process* on the host kernel, isolated with Linux **namespaces** (its own view of PIDs, network, filesystem, users) and limited with **cgroups** (CPU/memory caps). No guest OS → starts in milliseconds, near-zero overhead, dense packing. A VM virtualizes hardware (heavy, full OS); a container virtualizes the OS (light, shared kernel).

## Images & layers
A Docker **image** is a stack of read-only **layers** built from a \`Dockerfile\`. Layers are cached and shared — order your Dockerfile so things that change rarely (deps install) come *before* things that change often (your code), to maximize cache hits. A **container** is a running instance with a thin writable layer on top.

## Build them well
- **Multi-stage builds:** compile/build in a fat image, copy only the artifact into a slim runtime image. Smaller, fewer CVEs.
- **Small base images** (distroless, alpine) — less attack surface, faster pulls. (Mind alpine's musl quirks.)
- **Don't run as root**; \`USER\` a non-root account.
- **One concern per container** (the app, not the app + cron + nginx).
- **Config via env vars / mounted secrets**, never baked into the image.
- **\`.dockerignore\`** to keep build context small.

## Why it matters
Containers are the deployment unit of modern infra — the same artifact runs on your laptop, CI, and prod. They're the substrate Kubernetes orchestrates.`,
        staff: "Containers are table stakes, but the staff-relevant failures are mundane: bloated multi-gigabyte images that slow every deploy, secrets baked into layers (visible forever in image history), and running as root. Setting sane base-image and build standards across teams removes a long tail of security and performance papercuts."
      },
      {
        id: "kubernetes",
        title: "Kubernetes",
        tl: "A declarative control loop that keeps your desired container state true — powerful, and more than most teams need.",
        body:
`## The mental model
You declare **desired state** (YAML: "3 replicas of this image, this much CPU"); Kubernetes' **controllers** continuously **reconcile** actual → desired. Crash a pod, it's rescheduled; a node dies, its pods move. It's a control loop, not a script.

## Core objects (the ones to know)
- **Pod:** smallest unit — one or more co-located containers sharing network/storage. Ephemeral; you rarely create them directly.
- **Deployment:** manages a **ReplicaSet** of identical pods; handles rolling updates and rollbacks. Your stateless app lives here.
- **Service:** stable virtual IP/DNS name load-balancing across a set of pods (pods come and go; the Service endpoint is steady).
- **Ingress / Gateway:** L7 HTTP routing from outside into Services (host/path rules, TLS).
- **ConfigMap / Secret:** config and credentials injected as env/files.
- **StatefulSet:** for stateful pods needing stable identity/storage (databases — though managed DBs are usually wiser).
- **Namespace:** logical isolation/multi-tenancy.

## What it gives you
Self-healing, horizontal autoscaling (**HPA** on CPU/custom metrics), rolling deploys, service discovery, bin-packing across nodes, declarative everything (GitOps).

## The honest cost
Kubernetes is **operationally complex** — a steep learning curve, lots of moving parts, and real ways to hurt yourself (misconfigured resource limits → OOMKills or noisy neighbors; networking and RBAC are deep). For small teams/simple apps it's often over-engineering; managed PaaS (Cloud Run, ECS/Fargate, Fly, Render) or managed K8s (EKS/GKE/AKS) removes much of the burden. Adopt it when you genuinely have many services and need the orchestration.`,
        staff: "Kubernetes is the most over-adopted technology of the era — teams take on enormous operational complexity to run three services that a managed PaaS would handle. The staff judgment is matching the tool to actual scale: champion it when the service count and team genuinely warrant orchestration, and have the spine to say 'Cloud Run is enough' when they don't. Either way, push for *managed* control planes."
      },
      {
        id: "iac",
        title: "Infrastructure as Code",
        tl: "Your infrastructure is software too — version it, review it, and make it reproducible.",
        body:
`## Why
Click-ops (configuring infra by hand in a console) is unreproducible, undocumented, undiffable, and a SPOF in someone's memory. **IaC** defines infra in version-controlled files: reviewable in PRs, reproducible across environments, auditable, and recoverable after disaster. Dev/staging/prod become the same code with different variables.

## Declarative vs imperative
- **Declarative** (Terraform/OpenTofu, CloudFormation, Pulumi): describe the *desired end state*; the tool computes the diff and how to get there. The dominant model.
- **Imperative** (scripts, Ansible-ish): specify the *steps*. More control, more drift risk.

## Terraform — the lingua franca
- **HCL** describes resources across providers (AWS/GCP/Azure/everything).
- **\`plan\`** shows the diff before **\`apply\`** — always read the plan; it tells you what will change/destroy.
- **State file** tracks what exists (map of config → real resources). Store it **remotely** (S3 + locking, or Terraform Cloud) so the team shares it and can't corrupt it with concurrent applies. Protect it — it can contain secrets.
- **Modules** for reusable, composable components.

## Operational discipline
- **No manual changes** to IaC-managed resources → causes **drift** (reality diverges from code); Terraform will try to "fix" it, sometimes destructively.
- **Plan in CI**, require review, apply through automation — not from laptops.
- **Immutable infrastructure:** replace servers rather than mutate them (rebuild from image), so there are no unreproducible snowflake hosts.`,
        staff: "IaC is the foundation of everything else here — without it, every other reliability practice is built on sand (you can't reliably reproduce an environment you configured by hand). The staff contributions are usually about *discipline*: locked remote state, plan-review-in-CI, and stamping out the 'I just made one quick console change' habit that causes drift and the worst-kind-of-surprise outages."
      },
      {
        id: "cicd",
        title: "CI/CD Pipelines",
        tl: "Automate the path from commit to production so shipping is boring, fast, and safe.",
        body:
`## CI vs CD
- **Continuous Integration:** every push triggers build + test + lint + security scan, fast (minutes), so integration problems surface immediately instead of at a painful end-of-sprint merge. Requires a real automated test suite and small, frequent merges (**trunk-based development** beats long-lived branches).
- **Continuous Delivery:** every green build is *deployable* — automated through to a staging/prod-ready artifact, released with a button.
- **Continuous Deployment:** every green build *auto-deploys* to prod. Requires strong tests, canary, and rollback.

## A good pipeline
\`commit → build → unit tests → static analysis/lint → security scan (SAST, dependency/CVE, secret scan) → build immutable artifact (container image) → integration/e2e tests → deploy to staging → smoke tests → canary to prod → full rollout (with auto-rollback on SLO burn)\`.

## Principles
- **Fast feedback:** keep CI minutes-fast (parallelize, cache deps, shard tests) or developers route around it.
- **Build once, promote the same artifact** through environments — never rebuild per environment (that reintroduces "works in staging").
- **Pipeline as code**, versioned with the app (GitHub Actions, GitLab CI, etc.).
- **Make it the only path to prod** — no manual deploys, so the pipeline's safety checks are unavoidable.
- **Secure it:** the pipeline has prod credentials → it's a top supply-chain target. Least-privilege, signed artifacts, protected branches.

## Measure (DORA)
Deploy frequency, lead time for change, change-failure rate, MTTR — the four metrics that predict delivery performance.`,
        staff: "The CI/CD pipeline is the single highest-leverage tool you own: it's where you encode quality gates, security scans, and deploy safety *once* so they apply to everyone automatically. A slow or flaky pipeline silently destroys productivity and tempts people to bypass it. Investing in fast, trustworthy, safe pipelines is some of the most multiplicative work a staff engineer can do."
      },
      {
        id: "cloud",
        title: "Cloud Building Blocks",
        tl: "Learn the primitives, not the proprietary product names; every cloud rents you the same five things.",
        body:
`## The categories (provider-agnostic)
- **Compute:** VMs (EC2/GCE), containers (ECS/Fargate, Cloud Run, GKE), **serverless functions** (Lambda/Cloud Functions — event-driven, scale to zero, pay-per-call, but cold starts + time/memory limits + statelessness). Pick by how much control vs. operational burden you want.
- **Storage:** **object** (S3/GCS — cheap, durable, infinite, HTTP, the default home for blobs/backups/static assets; 11 nines durability), **block** (EBS — disks for VMs), **file** (EFS — shared POSIX). Object storage is the workhorse.
- **Networking:** **VPC** (your private network), subnets (public/private), security groups (firewall rules), load balancers, **DNS** (Route 53), CDN, private links. (See the networking topic.)
- **Managed data:** RDS/Aurora/Cloud SQL (managed Postgres — almost always worth it over self-hosting), DynamoDB/Spanner, ElastiCache (Redis), managed Kafka, managed search.
- **Identity:** **IAM** — who/what can do what. Roles, policies, least privilege. The thing people misconfigure into breaches.

## Principles that transfer
- **Managed over self-hosted** by default — let the cloud run the database/queue/cache; your differentiation isn't patching Postgres.
- **Design for failure:** instances die, AZs fail. Spread across **Availability Zones**; for serious uptime, multi-region (expensive, complex — justify it).
- **Everything has an API** → automate with IaC, never click-ops prod.
- **The shared responsibility model:** the cloud secures the infrastructure; *you* secure your config, data, and access. Most breaches are misconfiguration (a public S3 bucket, an over-broad IAM role), not the provider failing.

## On lock-in
Some lock-in is fine in exchange for leverage (managed services save enormous toil). Be deliberate: abstract where switching is plausible, embrace it where the value is high.`,
        staff: "Cloud fluency at staff level is about *primitives and trade-offs*, not memorizing service names — compute/storage/network/identity/managed-data are the same everywhere. The recurring high-stakes calls you'll weigh in on: managed vs self-hosted (usually managed), single vs multi-region (usually single until proven otherwise), and IAM least-privilege (the boring discipline that prevents the breach)."
      },
      {
        id: "networking",
        title: "Networking: DNS, TLS, HTTP, TCP",
        tl: "Every distributed system runs on the network; the bugs you can't explain usually live here.",
        body:
`## DNS
Names → IPs, hierarchically resolved and cached per **TTL**. Relevant because: **DNS is a common outage cause** (a bad change or expired record takes everything down), **TTL controls failover speed** (low TTL = faster failover, more lookups), and DNS-based load balancing/geo-routing is widespread. "It's always DNS" is a meme because it's often true.

## TLS / HTTPS
Encrypts in transit + authenticates the server (and optionally client, **mTLS**). A **handshake** (cert validation + key exchange) adds round-trips — **terminate TLS at the edge/LB**, reuse sessions, use modern versions (TLS 1.3 is faster, 1 round-trip). **Certificates expire** → automate renewal (Let's Encrypt/ACM); an expired cert is a self-inflicted outage. mTLS is the basis of zero-trust service-to-service auth.

## HTTP versions
- **HTTP/1.1:** one request at a time per connection (head-of-line blocking); browsers open multiple connections.
- **HTTP/2:** **multiplexing** many streams over one connection, header compression, server push. Big win for many small assets.
- **HTTP/3 (QUIC over UDP):** removes TCP-level head-of-line blocking, faster connection setup, better on lossy/mobile networks.

## TCP vs UDP
- **TCP:** reliable, ordered, connection-oriented (handshake, retransmission, flow & congestion control). The default; backpressure is built in.
- **UDP:** fire-and-forget, no guarantees, low overhead — real-time media, gaming, DNS, and QUIC's substrate.

## Things that bite
Connection setup cost (pool & reuse connections — don't open one per request), **keep-alive**, MTU/fragmentation, **head-of-line blocking**, and the latency floor set by physical distance (cross-region RTT is ~tens of ms you can't optimize away — only avoid).`,
        staff: "Networking is the layer everyone assumes works until it doesn't — and then a senior team can burn a day on a problem that's really a low DNS TTL, an expired cert, connection-pool exhaustion, or cross-region latency nobody accounted for. Enough networking fluency to *recognize* these failure signatures fast is a quiet staff superpower in incidents."
      },
      {
        id: "cost",
        title: "Cost & Efficiency",
        tl: "At scale, architecture decisions are spending decisions; cost is a real engineering constraint.",
        body:
`## Why it's your problem now
At small scale cloud cost is noise; at scale it's a major line item, and architectural choices *are* financial ones. Staff engineers are expected to weigh cost alongside latency and reliability — and a credible cost argument is often what gets a project approved or killed.

## Where the money goes (and the levers)
- **Compute:** right-size (most instances are over-provisioned), autoscale down off-peak, use **spot/preemptible** for fault-tolerant batch (up to ~70% cheaper), and **reserved/committed-use** discounts for steady baseline load. Serverless scales to zero (great for spiky/low traffic; can be pricey at high steady volume).
- **Data transfer / egress:** the sneaky one — **cross-AZ, cross-region, and internet egress all cost money**, often surprisingly a lot. Keep chatty traffic in-AZ; use CDN to cut origin egress; beware multi-region replication bandwidth.
- **Storage:** tier it — hot (SSD) vs cold/archive (Glacier-class) by access pattern; lifecycle policies to age data down automatically; delete what you don't need.
- **Databases:** often the biggest bill — caching, read replicas sized right, and not over-provisioning the primary.
- **Idle & waste:** unattached disks, forgotten dev environments, over-provisioned clusters, logs retained forever.

## Practices
- **Tagging + cost allocation** so spend maps to teams/features (you can't optimize what you can't attribute).
- **FinOps mindset:** make cost visible to engineers (dashboards, per-service cost), set budgets/alerts.
- **Cost per unit** (per request / per user / per transaction) as a tracked efficiency metric — raw cost grows with success; *unit* cost reveals real efficiency.`,
        staff: "Cost is a first-class engineering constraint that more junior engineers ignore — and a fluent cost/benefit argument is disproportionately persuasive with leadership. The classic staff catches: a surprise egress bill from chatty cross-AZ traffic, a 10× over-provisioned cluster, and the realization that the cheapest big win is usually deleting idle resources and right-sizing, not a clever rewrite."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "Get hands-on — this module is muscle memory you build by doing, not reading.",
        body:
`## Do (the fastest way to learn this)
- Containerize a real app with a multi-stage Dockerfile; shrink the image; run it locally.
- Stand up something on a managed PaaS (Cloud Run / Fly / Render) *and* on managed K8s — feel the complexity difference firsthand.
- Provision a small stack with Terraform (a VPC, a managed DB, a service), read the \`plan\`, then \`destroy\` it. Notice state and drift.
- Build a CI/CD pipeline that tests, builds an image, and deploys on green.

## Read
- **The Kubernetes docs "Concepts" section** — better than most courses.
- **Terraform's "Up & Running"** — Yevdokimov... actually Brikman — the practical IaC bible.
- Your cloud's **Well-Architected Framework** (AWS/GCP/Azure) — free, opinionated guidance on reliability, security, cost, performance.

## Certs (optional signal)
- A cloud associate-architect cert forces broad coverage of the primitives; useful as a structured checklist, not a goal in itself.`,
        staff: "Resist the temptation to learn every service — learn the *primitives* and the *trade-off axes* (managed vs self-hosted, simple vs scalable, cheap vs fast) deeply, because those transfer across clouds and across the next decade of tooling churn. Hands-on beats reading here; build and destroy real stacks."
      }
    ]
  },

  /* ============================================================ 7 */
  {
    id: "security",
    title: "Security Engineering",
    icon: "🔒",
    summary: "Enough applied security to design safe systems, review for the common holes, and not be the cause of the breach.",
    topics: [
      {
        id: "authn-authz",
        title: "Authentication & Authorization",
        tl: "Authn is who you are; authz is what you're allowed to do — conflating them is how access bugs happen.",
        body:
`## Two different questions
- **Authentication (authn):** *who are you?* Verify identity — password, passkey/WebAuthn, OAuth login, MFA.
- **Authorization (authz):** *what may you do?* Enforce permissions on every request. Most access-control bugs are missing/incorrect *authz*, even when authn is solid.

## Sessions vs tokens
- **Server sessions:** server stores session state, client holds an opaque cookie. Easy to revoke (delete server-side), but needs shared session storage (Redis) to scale statelessly.
- **JWT (stateless tokens):** signed claims the client carries; server verifies the signature without a lookup → scales beautifully. **The catch: you can't easily revoke a JWT before it expires.** So keep access tokens **short-lived** (minutes) + a **refresh token** (revocable) to mint new ones. Never put secrets in a JWT (it's signed, not encrypted — anyone can read the payload). Validate \`alg\`, issuer, audience, expiry.

## OAuth2 & OIDC
- **OAuth2** = *delegated authorization* (let App access your data on Service without sharing your password). Use the **Authorization Code flow + PKCE** for web/mobile. Don't invent your own.
- **OIDC** = an authentication layer on top of OAuth2 (adds an **ID token**) — "Sign in with Google/Okta". This is how you outsource login to an identity provider (SSO).

## Authorization models
- **RBAC:** roles → permissions (admin/editor/viewer). Simple, the common default.
- **ABAC:** policy over attributes (department, resource owner, time) — finer-grained.
- **ReBAC:** relationship-based (Google Zanzibar / OpenFGA) — "can edit if owner of the parent folder" — scales to complex sharing.

## Golden rules
Authorize on the **server**, on **every** request, at the **data layer** ("can *this* user touch *this* record?" — not just "is this an admin route?"). Default-deny. The frontend hiding a button is **not** authorization.`,
        staff: "The most common serious vuln in real apps isn't exotic — it's **broken object-level authorization** (IDOR): the API checks you're logged in but not that record #123 is *yours*, so changing the ID in the URL leaks another tenant's data. The staff habit is to push authorization checks down to the data-access layer and review for 'who owns this object?' on every endpoint — and to standardize authz so each team isn't reinventing it with subtle holes."
      },
      {
        id: "owasp",
        title: "Common Vulnerabilities (OWASP)",
        tl: "A handful of bug classes cause most real breaches; learn to recognize and prevent them by reflex.",
        body:
`## The high-frequency classes (OWASP Top 10, distilled)
- **Broken access control** (#1): IDOR, missing authz, privilege escalation. → Enforce authz server-side at the object level; default-deny.
- **Injection** (SQL, NoSQL, command, LDAP): untrusted input becomes code. → **Parameterized queries / prepared statements always** (never string-concatenate SQL); validate and allow-list input; avoid shelling out with user input.
- **Cross-Site Scripting (XSS):** attacker JS runs in a victim's browser. → **Context-aware output encoding**, a strict **Content-Security-Policy**, and frameworks that escape by default (React does — but \`dangerouslySetInnerHTML\` and \`href\` injection re-open it). Sanitize any HTML you render.
- **Cryptographic failures:** plaintext/weak storage of secrets, weak TLS. → TLS everywhere; hash passwords with **bcrypt/argon2** (never MD5/SHA-1, never plain); encrypt sensitive data at rest.
- **SSRF:** server fetches an attacker-controlled URL → reaches internal services/cloud metadata (\`169.254.169.254\` credential theft). → Allow-list outbound destinations, block link-local/internal ranges.
- **Security misconfiguration:** default creds, verbose errors, open buckets, missing headers. → Hardened defaults, least privilege, security headers (\`HSTS\`, \`CSP\`, \`X-Content-Type-Options\`).
- **Vulnerable dependencies:** most of your code is other people's. → Scan (SCA), patch promptly, pin/lock versions.
- **CSRF:** force a logged-in user's browser to submit a request. → SameSite cookies + anti-CSRF tokens.
- **SSRF/Deserialization/auth flaws** round it out.

## Mindset
Treat **all input as hostile**; trust boundaries are where validation happens. Defense in depth — assume one layer fails.`,
        staff: "You don't need to be a pentester, but you must recognize these classes on sight in design and code review — that's where they're cheapest to kill. The leverage move is *systemic prevention*: a query builder that makes parameterization the only easy path, a framework that escapes output by default, dependency scanning in CI, and a standard authz layer. Make the secure way the path of least resistance and the whole org gets safer without heroics."
      },
      {
        id: "crypto",
        title: "Cryptography in Practice",
        tl: "Don't invent it — use well-vetted primitives correctly; the failures are almost always in how you apply them.",
        body:
`## The cardinal rule
**Never roll your own crypto.** Use audited libraries (libsodium/NaCl, your platform's standard) and standard protocols (TLS). Nearly every cryptographic failure in the wild is *misuse* of good primitives, not a broken algorithm.

## The primitives, and what each is for
- **Hashing** (SHA-256): one-way fingerprint; integrity, not secrecy. **Not for passwords** alone.
- **Password hashing** (bcrypt, scrypt, **argon2**): deliberately *slow* + salted to resist brute force. This is the only correct way to store passwords. Per-password random salt; let the library handle it.
- **HMAC:** keyed hash for message authenticity/integrity (webhooks signatures, token signing).
- **Symmetric encryption** (AES-GCM, ChaCha20-Poly1305): same key encrypts/decrypts; fast; for data at rest and bulk data. Use **authenticated encryption (AEAD)** so tampering is detected. Never reuse a nonce.
- **Asymmetric** (RSA, ECC/Ed25519): public/private keypair — encrypt to a public key, sign with a private key. Powers TLS, JWT signing, SSH. Slow → used to exchange symmetric keys, not bulk data.

## Encryption in context
- **In transit:** TLS (you mostly just configure it right).
- **At rest:** disk/DB/field-level encryption; the hard part is **key management** (next topic), not the cipher.
- **Signing vs encrypting:** signing proves authenticity/integrity (JWT, releases, webhooks); encrypting provides confidentiality. JWTs are *signed, not encrypted* — readable by anyone.

## Common misuses to catch in review
ECB mode, reused nonces/IVs, hardcoded keys, MD5/SHA-1 for security, unsalted password hashes, comparing secrets with \`==\` (timing attacks → use constant-time compare), and "encoding" (base64) mistaken for "encryption".`,
        staff: "Your job isn't to be a cryptographer — it's to *stop* well-meaning engineers from hand-rolling crypto and to catch the classic misuses (plain SHA-256 passwords, hardcoded keys, base64-as-encryption) in review. Pointing teams at the right library and the right standard primitive, and making 'don't invent crypto' a firm norm, prevents the catastrophic, headline-making mistakes."
      },
      {
        id: "secrets",
        title: "Secrets & Key Management",
        tl: "Secrets in code or config are the breach waiting to happen; centralize, rotate, and scope them.",
        body:
`## The problem
Credentials, API keys, DB passwords, signing keys — leak one and an attacker has real access. The #1 mistake is **secrets in source control** (they live forever in git history even after deletion) or baked into container images/config files.

## Do it right
- **A secrets manager:** Vault, AWS Secrets Manager, GCP Secret Manager, Kubernetes Secrets (+ encryption at rest). Apps fetch secrets at runtime; secrets never touch the repo or the image.
- **Injection at runtime:** env vars or mounted files populated by the platform, not committed config.
- **Rotation:** secrets should rotate regularly and *automatically*; a leaked-but-rotated secret has a short blast radius. Design so rotation doesn't require downtime (support two valid keys during overlap).
- **Least privilege & scoping:** each service gets only the secrets it needs; scope keys to the minimum permissions and resources.
- **Prefer no long-lived secrets at all:** short-lived, automatically-issued credentials (cloud IAM roles for workloads, OIDC federation in CI, mTLS identities) beat static keys you have to store and rotate. This is the modern direction — *workload identity* over shared secrets.

## Detection & hygiene
- **Secret scanning** in CI and on the repo (gitleaks, GitHub secret scanning, pre-commit hooks) to catch leaks before they merge.
- **Audit access** to the secrets store; alert on anomalies.
- **Assume any leaked secret is compromised** — rotate immediately, don't rationalize.

## Encryption keys specifically
Use a **KMS** with envelope encryption (a master key in the KMS encrypts per-data **data keys**); the master key never leaves the KMS hardware. Rotate keys; keep an audit trail of every decrypt.`,
        staff: "Secret sprawl is one of the most common real-world security weaknesses, and it's preventable with *tooling and defaults*: a secrets manager wired into the platform, CI secret-scanning that blocks merges, and — the strategic move — pushing the org toward short-lived workload identities so there are fewer static secrets to leak in the first place. That last shift is exactly the kind of cross-cutting initiative staff engineers drive."
      },
      {
        id: "supply-chain",
        title: "Supply Chain & Zero Trust",
        tl: "Most of your code and your perimeter are things you didn't write — secure the dependencies and stop trusting the network.",
        body:
`## Supply chain security
The majority of your running code is third-party (libraries, base images, build tools). Attackers know this — compromise a popular dependency and you've compromised everyone downstream (SolarWinds, event-stream, Log4Shell, xz). Defenses:
- **Know what you ship:** generate an **SBOM** (software bill of materials); track every dependency and its version.
- **Scan continuously** (SCA tools — Snyk, Dependabot, Trivy) for known CVEs; patch promptly. Most exploited vulns are *known and patched* — the failure is not updating.
- **Pin & lock** versions (lockfiles); review/limit transitive deps; be wary of typosquats and brand-new low-reputation packages.
- **Secure the build:** the CI/CD system has prod access and is a prime target. Sign artifacts (Sigstore/cosign), verify provenance (SLSA framework), least-privilege build roles, protect the pipeline.

## Zero Trust
The old model: a hard perimeter, trusted internal network ("castle and moat"). It fails — once inside (a phished laptop, a compromised service), an attacker moves laterally freely. **Zero Trust** flips it: *never trust, always verify*, regardless of network location.
- **Authenticate & authorize every request** between services (mTLS service identity, signed tokens) — not "it came from inside the VPC, so it's fine".
- **Least privilege** everywhere; assume any component can be compromised; **micro-segment** so a breach in one service can't reach everything.
- **Verify device + identity + context** for human access, not just a VPN.

## Defense in depth
Layer controls so no single failure is catastrophic: network policy + auth + authz + encryption + monitoring. Assume each layer will eventually fail.`,
        staff: "Two shifts you'll likely champion: treating dependencies as a managed risk (SBOM, automated scanning, a fast-patch process for the next Log4Shell), and moving from perimeter trust toward zero-trust service identity (mTLS, no implicit 'internal network = safe'). Both are organization-wide changes that need someone with cross-team credibility to drive — squarely staff-level work, and increasingly table-stakes."
      },
      {
        id: "threat-modeling",
        title: "Threat Modeling",
        tl: "Systematically ask 'how could this be attacked?' during design, when fixes are cheap.",
        body:
`## What it is
A structured exercise, done *at design time*, to find security weaknesses before they're built. Far cheaper than finding them in production (or in a breach). The core questions: **What are we building? What can go wrong? What are we going to do about it? Did we do a good job?**

## A lightweight method (STRIDE)
Walk your design's data flows and trust boundaries, and for each component ask which of these apply:
- **S**poofing — can someone impersonate a user/service? → authentication.
- **T**ampering — can data be modified in transit/at rest? → integrity (signing, TLS, validation).
- **R**epudiation — can someone deny an action? → audit logging.
- **I**nformation disclosure — can data leak? → encryption, access control.
- **D**enial of service — can it be overwhelmed? → rate limiting, quotas, autoscaling.
- **E**levation of privilege — can someone gain more access than allowed? → authorization, least privilege.

## How to actually do it
1. **Draw a data-flow diagram** — components, data stores, and the **trust boundaries** they cross (user→server, service→service, app→third-party). Boundaries are where attacks happen.
2. **Enumerate threats** per element/boundary (STRIDE as a checklist).
3. **Rank by risk** (likelihood × impact) — you can't fix everything; prioritize.
4. **Decide mitigations** — or consciously accept/transfer the risk.

## When
On new systems, major changes, and anything handling sensitive data or money. Keep it lightweight and collaborative (a whiteboard hour with the team), not a 50-page document nobody reads.

## The attacker mindset
Ask "if I wanted to abuse this, how would I?" — for every input, every trust boundary, every assumption ("the client will send valid data" — no, it won't).`,
        staff: "Threat modeling is a skill you can *spread*: by running a few lightweight sessions, you teach a whole team to think like an attacker and bake the questions into their design process — so security shifts left and isn't a gate at the end. Modeling the trust boundaries on a whiteboard during design catches the expensive mistakes (an unauthenticated internal endpoint, an unvalidated trust boundary) for the price of an hour."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "Security is learned by adopting the attacker's mindset; practice on deliberately vulnerable targets.",
        body:
`## Read
- **OWASP Top 10** and the **OWASP Cheat Sheet Series** (free) — the practical, prioritized reference for web security. Bookmark the cheat sheets; consult them during design.
- **OWASP ASVS** — a checklist of verification requirements; great for "what does 'secure enough' mean here?"
- **The Tangled Web** — Zalewski — deep on browser/web security model (dated but foundational).

## Do
- Work through **PortSwigger Web Security Academy** (free, excellent, hands-on labs) — you'll *exploit* IDOR, XSS, SSRF, etc., which cements how to prevent them.
- Run a real threat-modeling session on a system you own. Draw the data-flow + trust boundaries; STRIDE each one.
- Turn on dependency scanning + secret scanning in a real repo and fix what it finds.

## Habit
- Add "how could this be abused?" as a standing question in your design reviews.`,
        staff: "You're not aiming to be the security team — you're aiming to be the engineer who catches the obvious holes in review, designs with trust boundaries in mind, and raises the whole team's security baseline through defaults and shared norms. The attacker mindset, once built (best via hands-on labs), is permanent and applies to every system you'll ever touch."
      }
    ]
  },

  /* ============================================================ 8 */
  {
    id: "architecture",
    title: "Architecture & Code at Scale",
    icon: "🧩",
    summary: "Structuring systems and codebases so large teams can move fast without stepping on each other — and the judgment for when not to.",
    topics: [
      {
        id: "monolith-micro",
        title: "Monolith vs Microservices",
        tl: "Microservices solve an organizational problem at a steep technical cost; most teams adopt them years too early.",
        body:
`## The honest framing
Microservices are primarily a solution to a **team-scaling / organizational** problem (many teams deploying independently), not a technical-performance one. They trade in-process simplicity for distributed-systems complexity. The default for most projects — and the right starting point for nearly all — is a **well-structured monolith**.

## Monolith — strengths & the real risk
Single deployable: simple to develop, test, deploy, debug; in-process calls (no network, no partial failure); easy transactions. The risk isn't "monolith" — it's the **big ball of mud**: no internal boundaries, everything coupled, so a change anywhere risks everywhere. A **modular monolith** (clear module boundaries, enforced dependencies, separate schemas per module) gets most of microservices' organizational benefits without the operational tax — and keeps the option to extract a service later.

## Microservices — what you actually buy and pay
*Buy:* independent deploy/scale/tech-choice per team, fault isolation, clear ownership at org scale.
*Pay:* the network is now in the middle of your app — latency, partial failure, retries, distributed transactions/sagas, eventual consistency, distributed debugging, service discovery, versioned contracts, a deployment platform, and far more operational surface. Plus **distributed monolith** — the worst outcome: services so coupled they must deploy together but with all the network pain and none of the independence.

## How to decide
Don't lead with microservices. Start modular-monolith; extract a service only when a *specific, present* pressure justifies it: a team that needs independent deploy cadence, a component with wildly different scaling needs, or a genuine fault-isolation boundary. **Boundaries first, distribution second** — get the modules right in-process, then the network is just an implementation detail of an already-good boundary.`,
        staff: "This is one of the most consequential architecture calls you'll influence, and the industry default is *wrong* — teams cargo-cult microservices and end up with a distributed monolith that's slower to build *and* operationally brutal. The staff move is usually to *resist* premature decomposition, champion the modular monolith, and insist that any service extraction be justified by a concrete organizational or scaling pressure that exists today — not 'we might need it someday'."
      },
      {
        id: "boundaries",
        title: "Service Boundaries & Domain-Driven Design",
        tl: "The hardest part of architecture is drawing the lines; DDD gives you a principled way to find them.",
        body:
`## Why boundaries are everything
Whether modules or services, the value is entirely in *where you cut*. Cut along the wrong seams and every feature crosses boundaries (chatty calls, distributed transactions, coordinated deploys) — you get all the cost and none of the benefit. Good boundaries are **loosely coupled** (change one without touching others) and **highly cohesive** (everything that changes together lives together).

## DDD's key tools
- **Bounded context:** an explicit boundary within which a model and its language are consistent. "Customer" means something different in Billing vs Support — a bounded context lets each have its own model instead of one bloated shared "Customer" that serves no one well. **Bounded contexts are the natural seams for services.**
- **Ubiquitous language:** the same terms in code, conversation, and the domain — so engineers and domain experts aren't translating. Misaligned language is a sign your boundaries are wrong.
- **Aggregates:** a cluster of objects with one **root** that guards invariants and is the transactional/consistency unit. Aggregate boundaries → good clues for what must stay together (and what can be eventually consistent across).
- **Context mapping:** how contexts relate (shared kernel, customer-supplier, anti-corruption layer). An **anti-corruption layer** translates between contexts so a messy upstream model doesn't leak into yours.

## Practical heuristics for cutting
- Follow the **business domains/capabilities**, not technical layers (don't make a "database service" and a "UI service").
- Align boundaries with **team ownership** (Conway's Law — your architecture will mirror your org chart whether you plan it or not, so plan it: design teams and boundaries together).
- Minimize the data and calls that cross a boundary; a boundary with a chatty, high-coupling interface is in the wrong place.
- Prefer boundaries where you can tolerate **eventual consistency** across them (synchronous strong-consistency across services is the pain you're trying to avoid).`,
        staff: "Drawing boundaries is the single highest-leverage and hardest architectural skill, because boundaries are *expensive to move later* — a wrong cut calcifies into years of cross-team friction. This is also where **Conway's Law** makes it a sociotechnical problem: you're designing the team structure and the service structure together. Getting this right (or steering a reorg/decomposition toward good seams) is quintessential staff work."
      },
      {
        id: "clean-arch",
        title: "Clean / Hexagonal Architecture",
        tl: "Keep business logic independent of frameworks, databases, and delivery mechanisms — but don't ceremony it to death.",
        body:
`## The core principle (dependency inversion)
Your **domain/business logic** should not depend on infrastructure (DB, web framework, message broker, third-party APIs). Instead, infrastructure depends on the domain via **interfaces (ports)** the domain defines. Dependencies point *inward*, toward the stable business rules; the volatile outer layers (which DB, which framework) plug in.

## The shapes (same idea, different names)
- **Hexagonal (Ports & Adapters):** the app core exposes **ports** (interfaces); **adapters** implement them for specific tech (a Postgres adapter, an HTTP adapter, a test mock). Swap adapters without touching the core.
- **Clean Architecture / Onion:** concentric layers — entities (core) → use cases → interface adapters → frameworks/drivers (outer). Same dependency rule: outer depends on inner, never the reverse.

## What it buys
- **Testability:** unit-test business logic with in-memory fakes, no database or HTTP needed → fast, reliable tests.
- **Replaceability:** change frameworks/DBs/queues without rewriting business rules (the rules don't even know what DB they use).
- **Clarity:** business logic isn't tangled with SQL strings and HTTP handlers; the domain reads like the domain.

## The ponytail caveat (important)
This is **frequently over-applied** — teams add five layers, interfaces with a single implementation, mappers between near-identical objects, and ceremony that triples the code for a simple CRUD app. The principle is sound; the dogmatic full application is often **accidental complexity**. Calibrate to the stakes: rich, long-lived **core domain** logic → worth the structure. A thin CRUD endpoint → a controller calling a repository is fine; don't build a hexagon around it.`,
        staff: "The staff skill here is *calibration*, not adoption. Clean architecture's principle (isolate business logic from infrastructure) is genuinely valuable for complex core domains and is what makes a system testable and evolvable. But the dogmatic full version is a top source of over-engineering — interfaces with one implementation, layers of mappers. Knowing *where* the ceremony earns its keep and where it's pure cost is exactly the judgment that separates staff from a senior who applies the pattern uniformly because a book said so."
      },
      {
        id: "patterns",
        title: "Design Patterns That Actually Matter",
        tl: "A handful of patterns earn their keep daily; the rest are vocabulary — know the names, resist forcing them.",
        body:
`## The genuinely useful ones
- **Strategy:** swap an algorithm/behavior behind an interface (different payment providers, ranking strategies). The honest core of much "clean" design.
- **Adapter:** wrap a third-party/legacy interface to fit yours — the basis of anti-corruption layers and ports/adapters.
- **Facade:** a simple interface over a complex subsystem; how you tame messy dependencies.
- **Observer / Pub-Sub:** decouple producers from consumers via events (the heart of event-driven design).
- **Decorator:** layer behavior (logging, caching, retries) around a call without touching it — middleware *is* this.
- **Repository:** abstract data access behind a collection-like interface (testability, swap the store).
- **Factory:** centralize complex object creation when construction logic is real (not for every \`new\`).
- **Dependency Injection:** pass dependencies in rather than constructing them inside — the enabler of testing and clean architecture. Arguably the most valuable habit of all.

## The honest take
Patterns are a **shared vocabulary** for solutions you'd often invent anyway — their main value at staff level is *communication* ("let's put an adapter here" conveys a design in three words). The anti-pattern is **pattern-itis**: forcing Singletons, AbstractFactories, and Visitors onto problems that didn't ask for them, adding indirection that obscures rather than clarifies.

## Beyond GoF
The patterns that matter most at scale are **architectural/integration** (covered across these modules): circuit breaker, bulkhead, saga, outbox, CQRS, sidecar, strangler fig, anti-corruption layer. Those solve the distributed problems GoF never addressed.

## SOLID, briefly
Useful principles, not laws: **S**ingle responsibility, **O**pen/closed, **L**iskov substitution, **I**nterface segregation, **D**ependency inversion. The deep one is **D** (dependency inversion) — it underpins testable, modular design. Apply the spirit; don't litigate the letter.`,
        staff: "At staff level, patterns are most valuable as a *communication compression* — naming a design so a team aligns in seconds — and as a *smell detector* (recognizing when code is reinventing a pattern badly). The trap to actively police is pattern-itis: indirection added for its own sake. The best senior engineers reach for the *simplest thing that works* (hello, ponytail) and use a pattern only when it genuinely reduces complexity, not to demonstrate sophistication."
      },
      {
        id: "api-evolution",
        title: "API Versioning & Backward Compatibility",
        tl: "Once others depend on your interface, you can't change it freely — evolve it without breaking them.",
        body:
`## The constraint
Any published interface — a REST API, a gRPC contract, an event schema, even an internal library used by many teams — has consumers you can't update in lockstep. Breaking it means a **coordinated multi-team migration**, the thing that makes large orgs slow. So the skill is **evolving without breaking**.

## Compatibility, defined
- **Backward compatible:** new server works with old clients (you can deploy the server first). Achieved by **additive-only** changes: add optional fields, add endpoints, add enum values *consumers tolerate*. Never remove/rename a field, change a type, make an optional field required, or change semantics.
- **Forward compatible:** old code tolerates new data (ignores unknown fields). Protobuf is designed for this; JSON consumers should ignore unknowns, not reject them. This decoupling lets producer and consumer deploy independently.

## Versioning strategies
- **Additive evolution (no version bump):** the preferred default — grow the schema compatibly and you rarely need v2 at all.
- **Explicit versions** (\`/v2\`, or a version header/media type) when you genuinely must break. Run **v1 and v2 in parallel**; you now own two surfaces until v1 is retired.
- **Schema registries** (for events/Kafka, Avro/Protobuf) enforce compatibility rules at publish time so a producer *can't* ship a breaking change.

## Deprecation — the part teams skip
A version you never retire is a version you maintain forever. Have a **deprecation policy**: announce, instrument usage (who's still on v1?), set a sunset date, communicate relentlessly, then remove. Without usage metrics and a sunset, "temporary" v1 lives for a decade.

## Migrations between versions
Use the **expand/contract (parallel-change)** pattern: add the new alongside the old, migrate consumers gradually, then remove the old — never a hard cutover.`,
        staff: "Backward compatibility is what lets a large org deploy continuously without lockstep coordination — and breaking a widely-used contract is one of the most expensive mistakes possible (it can stall dozens of teams). The staff contributions: enforcing additive-evolution discipline, getting schema-compatibility checks into CI so breaks are *impossible* to ship, and — the unglamorous one — actually driving deprecations to completion with usage data, because every un-retired version is a permanent tax on the org."
      },
      {
        id: "testing",
        title: "Testing Strategy at Scale",
        tl: "Tests are an investment in change velocity; spend it where it buys the most confidence per second.",
        body:
`## The pyramid (and its point)
Many fast **unit** tests (logic, milliseconds, no I/O), fewer **integration** tests (real DB/service interactions), fewest **end-to-end** tests (full system through the UI/API — slow, flaky, expensive to maintain). The shape is about **economics**: optimize total confidence per unit of time and maintenance. An **inverted pyramid** (mostly slow, flaky e2e) gives slow feedback and a suite people learn to ignore.

## The types and what each is *for*
- **Unit:** correctness of logic in isolation. Fast feedback, pinpoints failures. Don't over-mock into meaninglessness.
- **Integration:** the seams — does your code actually talk to Postgres/the queue/the API correctly? Where many real bugs hide (the unit tests passed, the SQL was wrong). Use real dependencies (Testcontainers) over heavy mocking.
- **Contract tests** (Pact): verify a service and its consumers agree on the interface *without* a full integration env — critical for microservices, catches breaking changes at the boundary. The scalable substitute for brittle cross-service e2e.
- **End-to-end:** a few critical user journeys only (login→checkout). High value, high cost — keep them few and stable.
- **Load/performance, security, chaos:** covered in their modules — also part of the strategy.

## Principles that matter at scale
- **Test behavior, not implementation** — tests coupled to internals break on every refactor and discourage the refactoring you want.
- **Fast & deterministic** — flaky tests are worse than no tests: they erode trust until people \`@skip\` or click "re-run" reflexively. Hunt and kill flakiness; quarantine, don't ignore.
- **Test at the right level** — push logic down to fast unit tests; reserve slow tests for what genuinely needs integration.
- **Coverage is a guide, not a goal** — 100% coverage of trivial getters proves nothing; cover the *risk*. Gaming a coverage number produces worthless tests.
- **Tests are first-class code** — readable, maintained, refactored. A test suite nobody trusts or understands is a liability.`,
        staff: "A fast, trustworthy test suite is the foundation of *change velocity* — it's what lets an org refactor and deploy fearlessly, so investing in it is investing in everyone's speed. The staff-level interventions are usually cultural and structural: killing flakiness (it silently destroys trust in the whole suite), pushing contract tests so microservices can evolve independently, and steering teams away from both the test-nothing and the test-everything-via-slow-e2e extremes. Test strategy *is* delivery strategy."
      },
      {
        id: "migrations",
        title: "Large-Scale Migrations & Refactors",
        tl: "Big-bang rewrites usually fail; the craft is changing a running system incrementally and reversibly.",
        body:
`## Why big-bang fails
The "stop everything and rewrite/migrate over a weekend" approach is high-risk and frequently a disaster: it's all-or-nothing (no safe rollback), it delays value for months, requirements move underneath you, and the cutover is a single terrifying moment. Almost every successful large migration is **incremental** — small reversible steps, value and validation along the way, abort possible at any point.

## The patterns
- **Strangler Fig:** wrap the old system with a routing layer (façade/proxy); incrementally build new functionality behind it and reroute slice by slice until the old system is "strangled" and removed. Continuous, reversible, no flag day. The canonical approach for replacing a legacy system.
- **Expand/Contract (parallel change):** for schema and API changes — *expand* (add the new, support both old and new), *migrate* (move readers/writers/data over gradually, often dual-writing), *contract* (remove the old once nothing uses it). Each step is independently deployable and reversible.
- **Branch by abstraction:** introduce an abstraction over the thing you're replacing, swap implementations behind it gradually — refactor a live codebase without a long-lived branch.
- **Dual-write / backfill / shadow:** write to old+new in parallel, backfill history, **shadow-read** and compare (serve old, log diffs against new) to build confidence before cutting over.

## Doing it safely
- **Feature flags** to control rollout and instantly roll back.
- **Migrate a slice first** (one tenant, low-risk traffic), validate, then expand.
- **Verify continuously** — reconciliation jobs comparing old vs new; don't trust, measure.
- **Always have a rollback** at every step; if a step isn't reversible, redesign it until it is.
- **Database migrations are the sharp edge** — backward-compatible only, expand/contract, never a destructive change coupled to a code deploy.`,
        staff: "Leading a large migration with zero downtime and no data loss is a *signature* staff accomplishment — and the discipline is always the same: make it incremental and reversible, never big-bang. The hardest part is often *organizational, not technical* — keeping momentum on a long migration, getting many teams to move off the old thing, and resisting the seductive 'let's just rewrite it clean' that throws away years of hard-won edge-case knowledge. Strangler-fig patience beats rewrite heroics almost every time."
      },
      {
        id: "tech-debt",
        title: "Managing Technical Debt",
        tl: "Debt is a tool, not a sin; the failure is taking it unconsciously and never paying interest.",
        body:
`## A useful definition
Tech debt is the **gap between the current design and the design the problem now needs** — the accumulated cost of past shortcuts (deliberate or not) and of requirements that outgrew the original design. Like financial debt, it's not inherently bad: taken deliberately to ship sooner, it can be a *smart* trade. It becomes dangerous when it's invisible, unmanaged, and compounding.

## Kinds (Fowler's quadrants)
Deliberate vs inadvertent × prudent vs reckless. *Prudent-deliberate* ("we'll ship the simple version and refactor after launch — and we mean it") is fine and often correct. *Reckless-inadvertent* ("what's layering?") is the dangerous kind. Naming which kind you're taking changes the conversation.

## The real cost: interest
Debt charges **interest** — every feature in a debt-laden area is slower and riskier, bugs cluster, onboarding slows, good engineers burn out fighting the code. The cost isn't the debt itself; it's the *compounding drag* on everything that touches it. So prioritize paying down debt in **high-traffic, frequently-changed** areas (high interest); ignore debt in stable code nobody touches (no interest — paying it down is wasted effort, a form of over-engineering).

## Managing it (the part that needs staff influence)
- **Make it visible:** a debt register/backlog, debt tagged in the tracker, "this is slow because X" called out — invisible debt never gets paid.
- **Quantify in business terms:** "this debt costs us ~30% velocity on the checkout flow and caused 3 of last quarter's incidents" — leadership funds *that*, not "the code is ugly".
- **Pay continuously, not in mythical 'refactor sprints':** the **boy-scout rule** (leave code a little better than you found it) and budgeting a steady slice (~10–20%) of capacity beats heroic stop-the-world cleanups that never get approved.
- **Prevent at the source:** good review, tests, and architecture create less debt than any amount of later cleanup.
- **Sometimes accept it forever:** debt in a component you'll delete next quarter is free. Don't gold-plate the doomed.`,
        staff: "Debt management is where deep technical judgment meets organizational influence — pure staff territory. The work is twofold: the *judgment* to target the debt that actually charges interest (and ignore the cosmetic debt that doesn't — chasing the latter is its own waste), and the *influence* to translate engineering pain into business language so leadership funds paydown. Framing it as 'this is costing us velocity and reliability *here*, with data' — not 'the code is bad' — is the skill that gets refactors approved and keeps a codebase livable for years."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "These ideas only solidify when you apply them to a real, messy, large codebase.",
        body:
`## Read
- **Domain-Driven Design Distilled** — Vaughn Vernon — the *short* DDD book; read this before the dense blue (Evans) and red (Vernon) ones.
- **Building Microservices** — Sam Newman — balanced, honest about costs; the standard text (and notably *not* a microservices cheerleader).
- **Refactoring** (2nd ed.) — Fowler — the mechanics of safe incremental change; pairs with his article on the **Strangler Fig**.
- **A Philosophy of Software Design** — Ousterhout — short, deep, on managing complexity and module design; an antidote to over-engineering.
- **Monolith to Microservices** — Newman — the migration patterns, done right.

## Do
- Take a tangled module in a real codebase and apply branch-by-abstraction or expand/contract to improve it *without* a big-bang rewrite — reversibly, with tests.
- Write a one-page proposal for paying down a piece of debt, quantified in velocity/incident terms. Practice the business framing.
- Map a system you know into bounded contexts; notice where the current boundaries fight the domain.`,
        staff: "This module is judgment over knowledge — the same pattern is right in one context and over-engineering in another, and only experience on real, large, evolving systems builds that calibration. Seek out the messy migration, the boundary-drawing exercise, the debt-vs-feature trade-off; those are the reps that make a staff engineer."
      }
    ]
  },

  /* ============================================================ 9 */
  {
    id: "languages",
    title: "Languages & Tooling to Expand",
    icon: "🛠️",
    summary: "You have JS/TS down — adding a systems language and a data language broadens the problems you can credibly own.",
    topics: [
      {
        id: "go",
        title: "Go for Backend Services",
        tl: "The pragmatic choice for cloud infrastructure and high-concurrency services — boring on purpose, and that's the point.",
        body:
`## Why learn it (coming from Node)
Go is the *lingua franca* of cloud-native infrastructure — Kubernetes, Docker, Terraform, Prometheus, etcd, and a huge share of modern backend services are written in it. As you move toward platform/infra-adjacent staff work, you'll *read* Go constantly even if you don't write it. It compiles to a single static binary (trivial deployment), starts instantly, and has excellent performance with a fraction of the operational weight of the JVM.

## What's genuinely different from Node
- **Concurrency is the headline:** **goroutines** (cheap, millions of them) + **channels** for communication ("share memory by communicating"). True parallelism across cores (no single event loop), but you write straight-line blocking code and the runtime multiplexes it — often simpler to reason about than async/await callback chains. \`select\`, \`sync\`, and context-based cancellation are the toolkit.
- **Static typing, compiled, fast** — but a *deliberately small* language: no inheritance (composition + interfaces), implicit interface satisfaction (structural), explicit error returns (\`if err != nil\` — verbose but explicit; no hidden exceptions).
- **Opinionated tooling:** \`gofmt\` ends formatting debates, built-in testing/benchmarking/race-detector/profiling (pprof), fast builds. Batteries included.

## The philosophy (why it feels "boring")
Go optimizes for **reading and maintaining** code in large teams over clever expressiveness. Few features, one obvious way, minimal magic. That's a feature — onboarding is fast and code is uniform across a big org.

## Where it shines / doesn't
*Great:* network services, APIs, CLIs, infra tooling, high-concurrency I/O-bound workloads. *Less ideal:* heavy numeric/scientific computing, complex generic abstractions (generics exist now but are modest), UI.`,
        staff: "Go is worth real fluency because it's the language of the infrastructure layer you're growing into — when you can read and contribute to the Kubernetes/Terraform/service-mesh ecosystem, a whole class of platform problems becomes yours to own. Its concurrency model is also the cleanest practical introduction to thinking about parallelism, which deepens your distributed-systems intuition. The 'boring by design' philosophy is itself a lesson: optimizing a language for team-scale maintainability over individual cleverness."
      },
      {
        id: "rust",
        title: "Rust for Systems & Performance",
        tl: "Memory safety without a garbage collector, enforced at compile time — the tool when correctness and performance both matter.",
        body:
`## The core idea (ownership & borrowing)
Rust guarantees **memory safety and data-race freedom at compile time, with no garbage collector**. The **borrow checker** enforces ownership rules: each value has one owner; you can have many immutable borrows *or* one mutable borrow, never both; values are freed deterministically when their owner goes out of scope. This eliminates whole bug classes — use-after-free, null derefs, buffer overflows, data races — *at compile time*. The famous learning curve is fighting the borrow checker until these rules become intuition.

## What you get
- **C/C++-class performance** (no GC pauses, no runtime overhead, fine-grained memory control) with **safety** you'd normally only get from a managed language. "Fearless concurrency" — the compiler rejects data races.
- A genuinely excellent type system: algebraic data types (enums), exhaustive pattern matching, \`Option\`/\`Result\` instead of null/exceptions (errors are values you must handle), traits (powerful interfaces), and strong generics. Many ex-functional-programmers love it.
- First-class tooling: \`cargo\` (build/dep/test), great compiler errors, \`clippy\`.

## Where it's winning
Systems programming, performance-critical services, WebAssembly, embedded, databases and infra (parts of Linux, Android, Windows, Firefox; tools like ripgrep, the Deno runtime, Polars, many new databases), and increasingly **performance-sensitive backend hot paths** where GC latency or efficiency matters. Also a rising choice for safe network/security-critical code.

## The honest trade-off
Rust costs **development velocity** — it's slower to write and learn than Go or TS, and the borrow checker is real friction. Use it where its guarantees *pay for themselves*: performance-critical paths, correctness-critical systems, long-lived infrastructure. For a typical CRUD service, Go or TS ships faster. It's a precision tool, not a default.`,
        staff: "You may not write Rust daily, but understanding *why* it exists sharpens your judgment about an entire trade-off axis — memory safety, GC vs no-GC, and where performance/correctness justify slower development. Knowing when a team should reach for Rust (a hot path melting under GC pressure, a correctness-critical component) versus when it's premature optimization that'll tank velocity is exactly the kind of technology-selection call staff engineers are asked to make. And its ownership model will permanently sharpen how you think about mutation and aliasing in *any* language."
      },
      {
        id: "python",
        title: "Python for Data, ML & Glue",
        tl: "The default language of data, ML, scripting, and automation — fluency here is increasingly non-optional.",
        body:
`## Why it earns a place in your kit
Python is the **undisputed language of data and machine learning** — the entire ecosystem (NumPy, Pandas, PyTorch, scikit-learn, and essentially all modern AI/LLM tooling) is Python-first. As ML and data work permeate every product, a staff engineer who can read and write Python can engage with data scientists and ML engineers as a peer, review their systems, and own the engineering quality of data/ML pipelines — instead of treating that half of the org as a black box. It's also the de-facto language for scripting, automation, glue code, and a lot of backend/API work (FastAPI, Django).

## What to know coming from TS
- **Dynamically typed**, but **type hints + mypy/pyright** give you gradual typing — *use them* in any serious codebase; untyped Python at scale is painful (the same lesson that drove you to TS over JS). FastAPI and Pydantic make typed, validated Python genuinely pleasant.
- **The GIL:** CPython's Global Interpreter Lock means threads don't run Python bytecode in true parallel → for CPU-bound parallelism you use **multiprocessing** or offload to native libs (NumPy releases the GIL); for I/O-bound concurrency, \`asyncio\` or threads are fine. (The GIL is being made optional in recent versions — watch that space.) This is *the* Python performance gotcha to understand.
- **Performance:** slow as an interpreter, but the heavy lifting lives in C/Rust extensions (NumPy, Pandas, Polars), so data workloads are fast where it counts. Don't write hot numeric loops in pure Python.

## The ecosystem to know
- **Data:** Pandas / **Polars** (faster, Rust-backed), NumPy, DuckDB, PySpark.
- **ML/AI:** PyTorch, scikit-learn, Hugging Face, the LLM tooling stack.
- **Web/API:** FastAPI (modern, typed, async), Django (batteries-included).
- **Tooling:** \`uv\`/\`poetry\` for env+deps (the ecosystem's historic weak point, now much improved), \`ruff\` (fast lint/format), pytest.`,
        staff: "Data and ML are no longer a separate department — they're threaded through most products, and a staff engineer who can't engage with that half of the system has a blind spot over an increasing share of the architecture. You don't need to be a data scientist; you need enough Python and ecosystem fluency to review a data pipeline, reason about an ML serving system's reliability, and collaborate credibly with ML engineers. As AI features become standard, this fluency shifts from 'nice to have' toward expected."
      },
      {
        id: "grpc-proto",
        title: "gRPC & Protocol Buffers",
        tl: "Schema-first, binary, code-generated service contracts — the standard for efficient internal service communication.",
        body:
`## Protocol Buffers (the schema)
**Protobuf** is a language-neutral, binary serialization format defined by a **schema (\`.proto\`)** that generates typed code in every major language. Versus JSON: dramatically smaller payloads, faster to parse, and **strongly typed with an enforced contract**. Crucially it's designed for **schema evolution** — fields have numbered tags; add new optional fields freely, never reuse/renumber a tag, and old and new code interoperate (forward+backward compatible by construction). That makes it ideal for long-lived, widely-shared contracts.

## gRPC (the RPC framework on top)
- Calls remote methods over **HTTP/2** using Protobuf messages — feels like calling a local function, with generated client/server stubs (no hand-written HTTP plumbing).
- **HTTP/2** gives multiplexing (many concurrent calls on one connection), and gRPC supports **four call types**: unary, server-streaming, client-streaming, and **bidirectional streaming** — first-class streaming is a real differentiator over REST.
- Built-in: deadlines/timeouts, cancellation, metadata, interceptors (middleware), pluggable auth, load-balancing awareness.

## Where it fits (vs REST/GraphQL)
- **Internal service-to-service** at scale — low latency, high throughput, strict contracts, polyglot services that must agree precisely. This is gRPC's home turf and why it's everywhere in microservice backends and infra (it's how Kubernetes components and countless service meshes talk).
- **Weaknesses:** not natively browser-friendly (needs **gRPC-Web** + a proxy), binary payloads aren't human-readable (harder to curl/debug), and it's heavier to set up than REST. For public/partner APIs, REST usually still wins on ubiquity and debuggability.

## The mindset shift
**Schema-first, contract-driven** development: the \`.proto\` *is* the API contract, reviewed and versioned independently, with codegen keeping every service in sync. This discipline — and Protobuf's evolution rules — is valuable even conceptually, and it underpins the schema-registry approach to event streams too.`,
        staff: "gRPC/Protobuf is the default nervous system of large microservice backends, so fluency here is practical infrastructure knowledge. But the deeper, transferable lesson is **schema-first, contract-driven design with built-in evolution rules** — Protobuf's discipline (numbered fields, additive-only changes) is the cleanest embodiment of the backward-compatibility principles that keep large orgs deployable. Bringing that contract-and-evolution rigor to a team's interfaces — whether gRPC, events, or REST — is high-leverage staff influence."
      },
      {
        id: "choosing",
        title: "Choosing the Right Tool (and Resisting Novelty)",
        tl: "Technology selection is a core staff responsibility; the skill is matching tools to problems and saying no to shiny things.",
        body:
`## The real skill isn't knowing languages — it's choosing
At staff level you're regularly the person who decides (or heavily influences) what language, framework, database, or platform a team adopts — a decision the org lives with for *years*. The competence isn't encyclopedic knowledge of every tool; it's a sound *decision framework* and the discipline to apply it over hype.

## A framework for the call
- **Problem fit first:** what does the workload actually need — concurrency, raw performance, data/ML ecosystem, rapid iteration, type safety, browser support? Match the tool's strengths to the dominant constraint, not to fashion.
- **Team & ecosystem reality:** the best language your team can't hire for, doesn't know, and can't operate is the wrong language. Existing expertise, hiring pool, library maturity, and operational familiarity are first-class factors, not afterthoughts. A "worse" tool the team is expert in often beats a "better" tool they're not.
- **Operational & maintenance cost:** every new tech is a permanent tax — monitoring, on-call expertise, upgrades, security patching, another failure mode, another thing to staff. Adding the *third* database or *fifth* language had better clear a high bar.
- **Boring technology is underrated:** mature, well-understood tools have known failure modes, deep documentation, large talent pools, and battle-tested tooling. Novelty carries hidden costs that surface at the worst time. Spend your limited "innovation budget" on the few things that are genuinely core to your differentiation; be boring everywhere else.
- **Reversibility:** prefer decisions you can undo cheaply; for one-way doors (a database, a core language, a primary cloud), slow down and prototype.

## Resisting résumé-driven & hype-driven development
A pervasive failure mode is choosing tech because it's exciting, new, or good for someone's résumé — not because it fits. The staff engineer is often the adult in the room asking "what problem does this *actually* solve for us that our current stack can't, and is that worth the cost?" Sometimes the answer justifies adoption; often it doesn't. Both answers are valuable — but the default should be skepticism toward novelty.`,
        staff: "This is the meta-skill the whole module builds toward, and it's quintessentially staff-level: technology selection is a high-stakes, long-lived, hard-to-reverse decision, and you're the person trusted to make it well. The mature stance is *informed conservatism* — know enough about Go, Rust, Python, and the alternatives to recognize genuine fit, but default to boring, proven, team-appropriate tools and reserve novelty for where it's truly differentiating. Saying a well-reasoned 'no' to an exciting-but-wrong technology, and a confident 'yes' to a boring-but-right one, is exactly the judgment that defines the role."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "Learn one new language deeply by building something real in it; breadth comes from there.",
        body:
`## Pick one and go deep first
Given your background, **Go is the highest-leverage next language** (infra ecosystem, concurrency, fast to learn, immediately useful). Add **Python** for data/ML fluency. Treat **Rust** as the one to *understand deeply but reach for selectively*.

## Resources
- **Go:** *A Tour of Go* (interactive, official) → ***The Go Programming Language*** (Donovan & Kernighan, the canonical book) → build a real CLI or service. *Effective Go* for idioms.
- **Rust:** ***The Rust Programming Language*** ("the Book", free, official — genuinely excellent) → *Rustlings* (hands-on exercises) → fight the borrow checker on a small real project until it clicks.
- **Python:** if you know programming, skip the beginner stuff — go straight to *Fluent Python* (Ramalho) for depth, and build something with FastAPI + Pandas/Polars.

## Do, don't just read
- Rebuild a small service you already understand in the new language — same problem, new tool, so you focus on the language not the domain.
- Read real open-source code in each (the standard library, a well-regarded project) — idioms transfer faster from reading good code than from tutorials.

## Mindset
- Aim for *fluency in one or two* and *literacy in several* — you need to read more languages than you write, and judge trade-offs across all of them.`,
        staff: "Polyglot literacy matters less for the coding and more for the *judgment*: each language you understand deeply adds a trade-off axis to your decision-making (GC vs not, dynamic vs static, ecosystem strengths). Go deep on one new language by building something real — the breadth that informs your technology-selection calls accumulates from there. You're optimizing for the ability to choose and reason, not to win a typing contest in five languages."
      }
    ]
  },

  /* ============================================================ 10 */
  {
    id: "craft",
    title: "The Staff Engineering Craft",
    icon: "🎯",
    summary: "The non-code skills that actually define the role: scope, judgment, influence, and force-multiplying a whole org.",
    topics: [
      {
        id: "archetypes",
        title: "The Staff Archetypes & What Changes",
        tl: "Staff isn't 'senior+1 in coding' — it's a different job measured in organizational impact, not personal output.",
        body:
`## The fundamental shift
SDE 2 → Senior is about technical depth and owning projects well. **Senior → Staff is a discontinuity, not a continuation.** Your impact is now measured by what *the organization* achieves, not what *you* personally ship. The hardest part for strong engineers: your individual coding output usually *decreases*, and that's correct — you trade lines of code for **leverage**. If you're still measuring yourself by your commit count, you'll feel like you're failing while actually succeeding.

## The four archetypes (Will Larson, *Staff Engineer*)
Most staff engineers lean toward one; the role flexes between them by company and need:
- **Tech Lead:** guides the direction and execution of one (often large) team — the bridge between technical strategy and shipping. The most common archetype.
- **Architect:** owns the technical direction and quality of a critical area or domain across teams — deep context, long-range design, the system's coherence.
- **Solver:** drops into the thorniest, highest-priority problems wherever they are and untangles them. The org's "send this person at the hard thing."
- **Right Hand:** operates as an extension of an engineering leader, carrying organizational leverage at the senior-leadership altitude (less common, very org-dependent).

## What the job actually becomes
- **Technical judgment at scale:** the high-stakes, ambiguous, cross-cutting decisions — and being *right often enough* that people trust your calls.
- **Force multiplication:** making everyone around you more effective (mentorship, better systems, unblocking, raising standards) rather than out-producing them.
- **Direction-setting:** identifying the *right* problems, not just solving assigned ones. Staff engineers find the work.
- **Glue work:** the cross-team coordination, alignment, and unblocking that nobody owns but the org needs (see the leverage topic).

## The mindset
"How do I make the whole team/org better?" replaces "How do I do this task excellently?" Your scope is the *system and the people around it*, not your tickets.`,
        staff: "The meta-point of this entire module: the technical depth in modules 1–9 is *necessary but not sufficient*. Plenty of brilliant engineers stall below staff because they keep optimizing personal output instead of organizational leverage. The promotion is a recognition that you're *already operating* at this altitude — solving ambiguous cross-cutting problems and multiplying others — so the path forward is to start doing the job before you have the title, and to let go of commit-count as your self-measure."
      },
      {
        id: "strategy",
        title: "Technical Strategy & Vision",
        tl: "Set a coherent technical direction that lets many people make aligned decisions without you in the room.",
        body:
`## Vision vs strategy (both are your job)
- **Technical vision:** a clear, compelling picture of the desired future state — "where are we trying to get the architecture/platform, and why is it worth it?" It aligns and motivates; people can self-direct toward a vision they understand.
- **Technical strategy:** the *plan and principles* for getting there given real constraints — what we'll do, what we explicitly won't, the trade-offs we're accepting, the sequence. Strategy is as much about **what to say no to** as what to pursue.

## What good strategy looks like
A useful framing (Rumelt's *Good Strategy/Bad Strategy*): a real strategy has a **diagnosis** (what's actually going on and why it matters), a **guiding policy** (the approach to address it), and **coherent actions** (concrete, aligned steps). **Bad strategy** is a list of goals/aspirations with no diagnosis or hard choices ("be more scalable, more reliable, faster" — that's a wish list, not a strategy).

## How you actually produce it
- **Diagnose honestly:** understand the business goals, the current system's real constraints, and where the genuine leverage is. Strategy disconnected from business reality is fantasy.
- **Make the hard trade-offs explicit:** every strategy chooses some things at the expense of others. Naming what you're *not* doing is what makes it actionable.
- **Write it down** (a vision/strategy doc) so it scales beyond conversations and survives your absence.
- **Build alignment, don't decree:** a strategy only works if people *believe* it and pull toward it. This is influence work — socialize, incorporate feedback, earn buy-in (see the next topics).
- **Think in years, not sprints:** staff strategy operates on a longer horizon — where should this platform/architecture be in 1–3 years, and what do we start now to get there?

## The payoff
A good technical strategy is a **force multiplier**: it lets dozens of engineers make locally-good decisions that add up to a coherent whole, *without* every decision routing through you. That decoupling — many aligned decisions made in your absence — is the entire point.`,
        staff: "Setting technical direction is the part of the role that most distinguishes it from senior — and the bar isn't 'have opinions,' it's 'produce a *real* strategy (diagnosis + hard choices + coherent actions) that the org actually adopts.' The two common failure modes are a vision nobody buys into (no influence/alignment work) and a 'strategy' that's just a goal list with no trade-offs (no diagnosis). Doing this well requires marrying deep technical judgment with the influence skills in the rest of this module — which is exactly why it's hard and valued."
      },
      {
        id: "design-docs",
        title: "Design Docs, RFCs & ADRs",
        tl: "Writing is the primary medium of staff-level technical leadership; it scales your thinking past the rooms you're in.",
        body:
`## Why writing is the core skill
At staff scope, your influence has to **scale beyond meetings**. A well-written document persuades people you'll never talk to, aligns teams across time zones, survives your vacation, and forces *you* to think rigorously (writing exposes the hand-waving that talking hides). The best staff engineers are almost always strong writers — it's not optional polish, it's the medium of the job.

## Design docs / RFCs (the big one)
A **design doc** (or RFC — Request for Comments) proposes a significant technical change and invites feedback *before* building. Typical anatomy:
- **Context & problem:** what are we solving and *why now*? What are the goals and **explicit non-goals**?
- **Proposed design:** the approach, key decisions, data flow/architecture, the interesting details.
- **Alternatives considered:** the options you rejected *and why* — this is the part that demonstrates real thinking and pre-empts "did you consider X?". Often the most valuable section.
- **Trade-offs, risks, and impact:** what this costs, what could go wrong, effects on other teams, security/cost/ops.
- **Rollout/migration plan** where relevant.

The doc's job is to **surface disagreement early**, when changing course is cheap. The review *is* the value — comments before code beat a rewrite after.

## ADRs (Architecture Decision Records)
Short, immutable records of a *single* significant decision: **context → decision → consequences**. They capture the *why* behind choices so future engineers (including you in two years) don't relitigate settled decisions or undo them without understanding the reasons. Cheap to write, enormously valuable as institutional memory. Keep them in the repo, append-only.

## How to write effectively
- **Lead with the conclusion** (BLUF — bottom line up front); busy readers shouldn't dig for the point.
- **Right-size to the stakes** — a one-pager for a medium decision, not a dissertation; not every change needs an RFC.
- **Make trade-offs and alternatives explicit** — that's where the credibility is.
- **Write for the audience** — a doc for execs and a doc for engineers are different documents.`,
        staff: "Writing is genuinely the highest-leverage skill of the role, and it's underrated by engineers who think the code speaks for itself — at scale, it doesn't; the *document* speaks, to people and times you can't reach in person. Mastering the design doc (especially a rigorous 'alternatives considered' that surfaces disagreement *before* the build) and the ADR (so decisions and their reasons persist) is how you lead technically across an org. If you improve one non-coding skill for staff, make it writing."
      },
      {
        id: "influence",
        title: "Influence Without Authority",
        tl: "Staff engineers lead through trust, expertise, and persuasion — not a reporting line; you have no one to order around.",
        body:
`## The defining constraint
Staff engineers are usually **individual contributors with no direct reports**. You're responsible for outcomes across teams you don't manage — so you cannot *mandate*, you must *influence*. Driving change through persuasion, trust, and credibility rather than positional authority is arguably *the* defining skill of the role, and the one most foreign to engineers used to winning on technical correctness alone.

## Why being right isn't enough
The hardest lesson for strong engineers: **being technically correct does not make change happen.** A better design that no one adopts has zero impact. Influence is how good ideas actually get implemented — and it's a learnable skill, not a personality trait you either have or don't.

## How influence actually works
- **Build trust and credibility over time:** a track record of sound judgment, delivering, and being right (and *gracefully* admitting when you're wrong) is the foundation everything else rests on. Influence is earned in advance and spent later.
- **Understand others' goals and constraints:** people adopt your idea when it helps *them* succeed. Frame proposals in terms of what the other person/team cares about, not just technical elegance. Genuine curiosity about others' problems is a superpower.
- **Build coalitions and relationships *before* you need them:** socialize ideas 1:1 first, line up support, address concerns privately — so the "decision meeting" ratifies an alignment you already built. Decisions are usually made before the meeting, in the hallways and DMs. Relationships are infrastructure.
- **Listen and incorporate, don't just broadcast:** people support what they helped shape. Strong-arming creates compliance; co-creation creates commitment. Often the *best* move is letting your idea become *their* idea.
- **Choose battles and meet people where they are:** pick the disagreements worth having; let small things go. Adapt the message to the audience.

## Pitfalls to avoid
Being the "smartest person who's always right" repels people and burns the trust you need — **how** you're right matters as much as *being* right. Condescension, "well actually," and winning arguments while losing allies are career-limiting at this level. Disagree respectfully; **disagree and commit** once a decision is made (relitigating settled calls erodes trust fast).`,
        staff: "This is the skill that most often gatekeeps the senior→staff transition, and it's where technically brilliant people get stuck — they keep trying to win on correctness in the room and wonder why nothing changes. Internalize that *your ideas only have impact if others adopt them*, and that adoption is won through trust, empathy for others' goals, coalition-building *before* the meeting, and the humility to let your idea become someone else's. The engineers who learn this become staff; the ones who insist on being right the loud way often plateau, however strong their tech."
      },
      {
        id: "scoping",
        title: "Scoping & Breaking Down Ambiguous Problems",
        tl: "Staff engineers turn vague, open-ended problems into concrete, sequenced, executable plans — often finding the problem first.",
        body:
`## The defining task
A hallmark of staff work is operating in **ambiguity**: you're handed a fuzzy problem ("our platform won't scale for next year's growth", "checkout reliability is hurting revenue") — or you *identify* it yourself — and you turn it into a concrete plan teams can execute. Junior engineers get well-defined tasks; staff engineers get *ambiguity and a mandate*, and the breaking-down is the value-add.

## Finding the right problem (often the real work)
Before solving, make sure it's the *right* problem. Staff engineers are expected to **identify high-impact problems**, not just solve assigned ones — to look across the system and org and ask "what's the most important thing we *should* be working on that no one's named?" Working hard on the wrong problem is the most expensive mistake there is, and avoiding it is disproportionately valuable.

## How to break it down
- **Clarify the actual goal & success criteria:** what does "done"/"good" mean, measurably? Vague goals produce vague work. Push relentlessly for the underlying *why* and the real constraints.
- **Decompose into independent, sequenced pieces:** find natural seams; identify what can parallelize vs. what must be sequential; surface dependencies and the critical path early.
- **De-risk the unknowns first:** identify the riskiest assumptions and validate them cheaply (a spike, a prototype, a quick proof) *before* committing the org. Front-load learning; don't discover the fatal flaw in month four.
- **Right-size the increments:** carve out a valuable, shippable first slice (avoid big-bang); define milestones that deliver and validate incrementally so you can course-correct.
- **Make trade-offs and scope explicit:** what's in, what's out, what's deferred. Negotiating scope against time/quality is core — and saying "not now" to good ideas is part of it.

## The output
A clear plan: the problem and why it matters, the approach, the phases/milestones, the risks and how they're mitigated, ownership, and how you'll know it's working. Concrete enough that *others can execute it without you driving every step* — that decoupling is the goal.`,
        staff: "Comfort with ambiguity is a core differentiator — the willingness to step into a fuzzy, scary, undefined problem and impose clarity is exactly what earns trust at this level, because most people *avoid* ambiguity. Two things elevate it to staff: first, the judgment to ensure you're solving the *right* problem (often by finding it yourself), since effort on the wrong problem is the costliest error; and second, de-risking the unknowns early so the org doesn't march months in the wrong direction. Turning 'this is a mess and no one knows where to start' into an executable plan is the job."
      },
      {
        id: "mentorship",
        title: "Leverage: Mentorship, Glue Work & Force Multiplication",
        tl: "Your output is now what others produce because of you; invest in people and systems, not just your own keyboard.",
        body:
`## Leverage is the whole game
Staff impact comes from **multiplication, not addition** — the same hours that once produced your code now need to produce *other people's improved output*. The reframe: a few hours unblocking five engineers, preventing a bad architecture, or mentoring someone to handle a class of problems themselves vastly outproduces those hours spent coding alone. Constantly ask: *"what's the highest-leverage thing I could do right now?"* — it's rarely the next ticket.

## Mentorship & growing others
- **Multiply through people:** raising the skill of engineers around you compounds — you're building capacity that outlasts any feature you'd ship. Code review, pairing, design feedback, and career mentorship are leverage, not distractions from "real work."
- **Teach problem-solving, not answers:** the goal is engineers who can handle the *next* problem without you — give frameworks and ask guiding questions, don't just hand solutions. Create autonomy, not dependency.
- **Sponsor, don't just mentor:** advocate for people, hand them stretch opportunities and visibility. Sponsorship (spending your credibility on someone) moves careers more than advice does.
- **Spread knowledge deliberately:** docs, tech talks, design reviews, good examples in the codebase — reduce the bus-factor and level up the whole team's baseline. Be a teacher at scale.

## Glue work (the unglamorous multiplier)
The cross-team coordination, alignment, unblocking, decision-facilitation, and "noticing what's falling through the cracks" that **nobody is assigned but the org needs** to function. It's often invisible and undervalued in performance reviews — yet it's frequently what holds a large effort together, and stepping into it is deeply staff-level. The catch: do *enough* to multiply the org, but don't let it fully consume you into a coordinator who's lost technical edge. Balance it consciously, and make it *visible* (narrate the impact) so it's recognized, not taken for granted.

## Raising the bar (multiplying through systems)
Better tooling, templates, standards, paved roads, automation, and defaults that make the *right* thing the *easy* thing — these multiply across everyone, forever, without your ongoing involvement. A good linter rule, a safe-by-default library, a paved deployment path, or a reusable pattern can outproduce years of your individual coding. Systemic leverage scales even better than mentorship because it doesn't require your time per use.`,
        staff: "This is the operational heart of being a force multiplier — and it requires actively *letting go* of the satisfaction of personal output, which is genuinely hard for engineers who got here by being great individual contributors. The leverage hierarchy roughly: fix it yourself (lowest) → teach someone to fix it → build a system so it can't break (highest). Glue work and mentorship are undervalued precisely because they're hard to see on a commit graph, so the staff skill is both *doing* them and making their impact legible. Optimize for the org's output, not your own."
      },
      {
        id: "communication",
        title: "Communicating Up, Down & Across",
        tl: "Adapt altitude to your audience: executives, peers, and engineers each need a different version of the same truth.",
        body:
`## Why this is a distinct skill
At staff scope you communicate with **executives, product, peers across teams, and engineers** — each needs the message at a different *altitude* and in their own language. The same technical reality must be told as ROI/risk to a VP, as trade-offs to fellow architects, and as concrete guidance to implementers. Mastering this range is what lets you operate across the whole org, and it's a frequent gap for engineers used to talking only to other engineers.

## Communicating *up* (to leadership)
- **Lead with impact and the bottom line**, then support — execs want the "so what" first (BLUF), not the build-up. Respect their time.
- **Translate tech into business terms:** cost, risk, revenue, time-to-market, customer impact. "We have unbounded technical debt in checkout" → "checkout changes take 3× longer and caused 3 of last quarter's incidents, costing ~X; here's the fix and its payback." That's what gets funded.
- **Bring options and a recommendation, not just problems** — and quantify trade-offs. Be the person who clarifies decisions for leadership, not the one who dumps complexity on them.
- **Be honest about risk and uncertainty** — calibrated candor builds the trust that makes your future recommendations land.

## Communicating *across* (peers/other teams)
- **Understand their goals and constraints first**; frame in terms of mutual benefit (this is the influence skill in action). Negotiate and align rather than dictate.
- **Disagree respectfully and find shared ground** — you'll work with these people for years; relationships outlast any single decision.

## Communicating *down* (to engineers)
- **Provide context and the *why*,** not just the what — engineers execute better and make better local decisions when they understand the reasoning and the goal.
- **Be concrete and actionable;** make the path clear. And **listen** — the people doing the work often see problems you can't from your altitude.

## Cross-cutting craft
- **Know your audience and adjust altitude** — depth and jargon for engineers, outcomes and trade-offs for leaders. Reading the room is half the skill.
- **Be concise and clear; lead with the point.** Clarity is respect for the reader's time, and the densest signal wins.
- **Listen as much as you broadcast** — communication is two-way; understanding precedes influencing.
- **Tailor the medium** — a quick Slack, a doc, a diagram, a meeting, a talk — to the message and audience.`,
        staff: "Audience-adaptive communication is the connective tissue that makes everything else in this module *work* — strategy, influence, scoping, and leverage all depend on conveying the right message at the right altitude to the right people. The skill most engineers lack and most need: translating between the technical and business worlds, especially communicating *up* in terms leadership acts on (impact, risk, ROI — not implementation detail). A staff engineer who can make a VP understand a technical trade-off's business stakes, and an engineer understand the strategic *why* behind their work, becomes the indispensable bridge the whole org routes through."
      },
      {
        id: "resources",
        title: "Resources & Next Steps",
        tl: "This is the half of staff that books and reps teach better than any course — read widely, then practice deliberately.",
        body:
`## Read (the canon)
- **Staff Engineer: Leadership Beyond the Management Track** — Will Larson — *the* book on the role: archetypes, getting there, and doing the job. Start here. (Pair with his **staffeng.com** and the **StaffEng stories**.)
- **The Staff Engineer's Path** — Tanya Reilly — the best practical companion: the "big picture," execution, and leveling-up-others lenses. Read alongside Larson.
- **An Elegant Puzzle** — Larson — systems thinking for eng organizations (more management-flavored but valuable context).
- **Good Strategy / Bad Strategy** — Rumelt — what real strategy is (diagnosis + hard choices), beyond goal lists.
- **The Manager's Path** — Camille Fournier — even on the IC track, understanding management makes you far more effective at influence and communicating up.
- **Crucial Conversations** / **Never Split the Difference** — for the hard influence/negotiation conversations the role demands.

## Do (where the real learning is)
- **Start acting at the next level now** — you're promoted *after* you're already operating there. Find an ambiguous cross-team problem and drive it; write the strategy doc; mentor deliberately.
- **Write more, publicly and internally** — design docs, RFCs, ADRs, tech talks. Treat writing as the core skill it is.
- **Find a sponsor**, not just a mentor — someone who'll advocate for you and hand you staff-scoped opportunities.
- **Seek feedback on the non-technical dimensions** (influence, communication, presence) — these are your likely growth edges, and they're invisible without others' input.

## Mindset
- You already have (or are building) the technical depth in modules 1–9. The leap to staff is mostly *this* module: judgment, influence, leverage, and communication applied to ambiguous, organizational problems.`,
        staff: "If you internalize one thing: the senior→staff transition is gated far more by *this* module than by any technical gap — most engineers who stall are technically ready but haven't built the influence, communication, leverage, and ambiguity-comfort the role demands. Read Larson and Reilly, then deliberately *practice the role before you hold the title* — drive an ambiguous cross-team effort, write the strategy, multiply others. The title follows the behavior, not the other way around."
      }
    ]
  }

  ]
};
