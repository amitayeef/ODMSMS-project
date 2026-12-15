async function savePackages(c, serviceId, packages = []) {
  const valid = packages.filter((p) => p.package_name && Number(p.price) > 0 && Number(p.duration_days) > 0);
  for (const p of valid) {
    await c.query(
      `INSERT INTO service_package(service_id, package_name, price, duration_days, features) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (service_id, package_name)
       DO UPDATE SET price = EXCLUDED.price, duration_days = EXCLUDED.duration_days, features = EXCLUDED.features`,
      [serviceId, p.package_name, p.price, p.duration_days, p.features || null]);
  }
  // remove tiers that were dropped (only if never ordered)
  await c.query(
    `DELETE FROM service_package WHERE service_id = $1 AND package_name <> ALL($2::text[])
       AND NOT EXISTS (SELECT 1 FROM order_item oi WHERE oi.package_id = service_package.package_id)`,
    [serviceId, valid.map((p) => p.package_name)]);
  return valid.length;
}

module.exports = { savePackages };
