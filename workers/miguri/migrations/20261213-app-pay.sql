-- Separate private ledger. No raw order number, game account or payment method.
CREATE TABLE IF NOT EXISTS miguri_app_pay (
  user_id TEXT NOT NULL,
  order_key TEXT NOT NULL CHECK(length(order_key) = 64),
  game TEXT NOT NULL CHECK(game IN ('sakukoi','hinakoi','unisonair','nogikoi','nogifes','nogifra')),
  purchased_on TEXT NOT NULL,
  yen INTEGER NOT NULL CHECK(yen BETWEEN 1 AND 10000000),
  PRIMARY KEY (user_id, order_key)
) WITHOUT ROWID;
