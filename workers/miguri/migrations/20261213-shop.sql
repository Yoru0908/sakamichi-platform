-- Private receipts, never joined to public history or attendance rankings.
CREATE TABLE IF NOT EXISTS miguri_shop (
  user_id TEXT NOT NULL,
  order_key TEXT NOT NULL CHECK(length(order_key) = 64),
  source TEXT NOT NULL CHECK(source IN ('saku_goods','hina_goods','nogi_goods','saku_fc','hina_fc','sakucolle')),
  purchased_on TEXT NOT NULL,
  yen INTEGER NOT NULL CHECK(yen BETWEEN 1 AND 10000000),
  PRIMARY KEY(user_id, source, order_key)
) WITHOUT ROWID;
