const ORDER_SQL = `
SELECT o.order_id, o.order_date, o.total_amount, o.discount_amount, o.status,
       c.code AS coupon_code, cp.company_name, u.full_name AS client_name, i.invoice_number,
 (SELECT json_agg(json_build_object('item_id', oi.item_id, 'service_id', s.service_id, 'service_title', s.title,
          'package_name', sp.package_name, 'quantity', oi.quantity, 'unit_price', oi.unit_price,
          'notes', oi.requirement_notes) ORDER BY oi.item_id)
    FROM order_item oi JOIN service_package sp ON sp.package_id = oi.package_id
    JOIN service s ON s.service_id = sp.service_id WHERE oi.order_id = o.order_id) AS items,
 (SELECT json_agg(json_build_object('payment_id', p.payment_id, 'status', p.payment_status,
          'transaction_id', p.transaction_id, 'method', pm.method_name, 'amount', p.amount) ORDER BY p.payment_id)
    FROM payment p JOIN payment_method pm ON pm.method_id = p.method_id WHERE p.order_id = o.order_id) AS payments,
 (SELECT json_agg(json_build_object('new_status', h.new_status, 'changed_at', h.changed_at,
          'remark', h.remark, 'by', ua.full_name) ORDER BY h.history_id DESC)
    FROM order_status_history h LEFT JOIN user_account ua ON ua.user_id = h.changed_by
    WHERE h.order_id = o.order_id) AS history,
 (SELECT json_agg(json_build_object('deliverable_id', d.deliverable_id, 'title', d.title, 'file_url', d.file_url)
          ORDER BY d.deliverable_id)
    FROM deliverable d JOIN order_item oi2 ON oi2.item_id = d.item_id WHERE oi2.order_id = o.order_id) AS deliverables,
 (SELECT json_agg(json_build_object('service_id', r.service_id, 'rating', r.rating))
    FROM review r WHERE r.order_id = o.order_id) AS reviews
FROM service_order o
JOIN client_profile cp ON cp.client_id = o.client_id
JOIN user_account u ON u.user_id = cp.user_id
LEFT JOIN coupon c ON c.coupon_id = o.coupon_id
LEFT JOIN invoice i ON i.order_id = o.order_id`;

module.exports = { ORDER_SQL };
