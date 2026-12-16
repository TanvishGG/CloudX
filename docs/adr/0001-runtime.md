# 1. Single owner for live channels

Accepted. Use React, Vite and CSS for a static client with a Hono Node server. A single process keeps SSH keys, terminal streams, preview capabilities and unlocked keys in one session boundary. This saves distributed state complexity at the cost of losing all interactive channels on restart. Use explicit PostgreSQL queries with node-postgres for locks, constraints and migrations. Additional workers require sticky routing and a durable lease protocol first.
