/** Read-only reporting queries for the dashboard, analytics and reports. */
const db = require('../db');

const n = async (sql, args = []) => (await db.get(sql, args)).c;
const GROUP_COLUMNS = { city: 'city', type: 'property_type', dealer: 'dealer_name', status: 'status', approval: 'approval' };

module.exports = {
  GROUP_COLUMNS,

  async dashboard() {
    const since7 = db.dialect.sinceDays(7);
    const [totalUsers, tenants, dealers, blocked, newUsers7, totalProps, pending, active, featured, newProps7] = await Promise.all([
      n('SELECT COUNT(*) c FROM users'),
      n("SELECT COUNT(*) c FROM users WHERE role = 'tenant'"),
      n("SELECT COUNT(*) c FROM users WHERE role = 'dealer'"),
      n("SELECT COUNT(*) c FROM users WHERE status = 'blocked'"),
      n(`SELECT COUNT(*) c FROM users WHERE created_at >= ${since7}`),
      n('SELECT COUNT(*) c FROM properties'),
      n("SELECT COUNT(*) c FROM properties WHERE approval = 'pending'"),
      n("SELECT COUNT(*) c FROM properties WHERE is_active = 1 AND approval = 'approved'"),
      n('SELECT COUNT(*) c FROM properties WHERE is_featured = 1'),
      n(`SELECT COUNT(*) c FROM properties WHERE created_at >= ${since7}`),
    ]);
    const [recentProps, recentUsers, byType, byCity, avg] = await Promise.all([
      db.all('SELECT id, title, city, price, approval, created_at FROM properties ORDER BY created_at DESC LIMIT 6'),
      db.all('SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC LIMIT 6'),
      db.all("SELECT COALESCE(property_type,'unknown') AS label, COUNT(*) AS value FROM properties GROUP BY 1 ORDER BY 2 DESC"),
      db.all("SELECT COALESCE(city,'unknown') AS label, COUNT(*) AS value FROM properties GROUP BY 1 ORDER BY 2 DESC LIMIT 8"),
      db.get('SELECT AVG(price) AS v FROM properties WHERE price IS NOT NULL'),
    ]);
    return {
      users: { total: totalUsers, tenants, dealers, blocked, new_last_7_days: newUsers7 },
      properties: { total: totalProps, pending, active, featured, new_last_7_days: newProps7, average_price: avg.v },
      recent_properties: recentProps, recent_users: recentUsers, properties_by_type: byType, properties_by_city: byCity,
    };
  },

  async signupsAndListings(days) {
    const since = db.dialect.sinceDays(days);
    const [u, p, byApproval] = await Promise.all([
      db.all(`SELECT date(created_at) AS d, COUNT(*) AS c FROM users WHERE created_at >= ${since} GROUP BY 1 ORDER BY 1`),
      db.all(`SELECT date(created_at) AS d, COUNT(*) AS c FROM properties WHERE created_at >= ${since} GROUP BY 1 ORDER BY 1`),
      db.all('SELECT approval AS label, COUNT(*) AS value FROM properties GROUP BY 1'),
    ]);
    return { users: u, properties: p, byApproval };
  },

  propertyReport({ group, from, to }) {
    const col = GROUP_COLUMNS[group] || 'city';
    const where = [];
    const params = [];
    if (from) { where.push('date(created_at) >= ?'); params.push(from); }
    if (to) { where.push('date(created_at) <= ?'); params.push(to); }
    return db.all(
      `SELECT COALESCE(${col},'unknown') AS label, COUNT(*) AS listings, ROUND(AVG(price),0) AS avg_price,
              MIN(price) AS min_price, MAX(price) AS max_price
       FROM properties ${where.length ? 'WHERE ' + where.join(' AND ') : ''} GROUP BY 1 ORDER BY listings DESC LIMIT 200`,
      params
    ).then((rows) => ({ column: col, rows }));
  },
};
