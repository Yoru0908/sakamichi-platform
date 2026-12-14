// The Music display quantity can already be the paid portion of a partial win.
// Cap against the draw, never subtract the same cancellation from paid_tickets twice.
export const HELD_TICKETS_SQL = `CASE WHEN e.source = 'fortunemusic'
  THEN MAX(0, MIN(COALESCE(e.paid_tickets, 0), e.won_tickets - COALESCE(e.lapsed_tickets, 0)))
  ELSE e.tickets - COALESCE(e.lapsed_tickets, 0) END`;
