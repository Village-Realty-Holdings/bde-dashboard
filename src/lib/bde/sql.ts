// SQL copied verbatim from the Neon Function (v1 source/index.mjs, md5 d62090bc5a149da87b74350e20b135dc).
// The whole JSON payload is built inside Postgres and returned as one text value. Do not edit these
// statements: the page computes every number from their exact output (BDE View handoff, section 5).

// Read-only payload, copied from build_payload() without its refresh/snapshot steps (guide section 5.2).
export const PAYLOAD_SQL = `SELECT json_build_object(
  'generatedAt', now(),
  'dataLoadedAt', (SELECT max(loaded_at) FROM contactpoint.opportunities_load_log),
  'touchRefreshedAt', (SELECT refreshed_at FROM bd_dashboard.refresh_log WHERE what = 'first_touch'),
  'rows', (SELECT json_agg(json_build_array(v.opptyid, v.shop, coalesce(v.opp_name,''), v.stagename, v.opp_status,
            v.created_dt - date '1970-01-01',
            CASE WHEN v.is_signup THEN v.signed_dt - date '1970-01-01' END,
            CASE WHEN v.ra_sent_dt <= current_date THEN v.ra_sent_dt - date '1970-01-01' END,
            round(v.monetaryvalue)::bigint, v.beds, v.lost_reason, v.lead_source,
            v.soldlostkeep, f.minutes_to_first_touch, f.prior_touch_flag, f.bulk_import_day,
            (v.lead_source_raw = '(blank)'), v.signed_dt - date '1970-01-01', v.location_id))
           FROM bd_dashboard.v_opps v LEFT JOIN bd_dashboard.mv_first_touch f ON f.opptyid = v.opptyid
           WHERE v.created_dt IS NOT NULL AND EXISTS (SELECT 1 FROM bd_dashboard.shop_dim d WHERE d.shop = v.shop)),
  'notfit', (SELECT json_agg(json_build_array(shop, d, src, n)) FROM (
              SELECT coalesce(r.to_shop, o.bd_shop_abbreviation) shop,
                     (o.date_created AT TIME ZONE 'America/Denver')::date - date '1970-01-01' d,
                     bd_dashboard.map_lead_source(o.leadsource) src, count(*) n
              FROM contactpoint.opportunities o LEFT JOIN bd_dashboard.shop_rollup r ON r.from_shop = o.bd_shop_abbreviation
              WHERE o.stagename = 'Not Fit for Program' AND o.date_created >= date '2025-01-01'
                AND NOT EXISTS (SELECT 1 FROM bd_dashboard.excluded_contacts xc WHERE xc.name_key = bd_dashboard.contact_name_key(o.primarycontactname))
                AND NOT EXISTS (SELECT 1 FROM bd_dashboard.excluded_contact_patterns xp WHERE bd_dashboard.contact_name_key(o.primarycontactname) LIKE xp.pattern)
              GROUP BY 1, 2, 3) x),
  'rproj', (SELECT json_agg(json_build_array(o.opptyid, coalesce(r.to_shop, o.bd_shop_abbreviation),
              (o.date_created AT TIME ZONE 'America/Denver')::date - date '1970-01-01', coalesce(o.opp_name,''),
              round(o.monetaryvalue)::bigint, o.location_id))
            FROM contactpoint.opportunities o LEFT JOIN bd_dashboard.shop_rollup r ON r.from_shop = o.bd_shop_abbreviation
            WHERE o.stagename = 'Realtor Projections' AND o.date_created >= date '2025-01-01'
              AND NOT EXISTS (SELECT 1 FROM bd_dashboard.excluded_contacts xc WHERE xc.name_key = bd_dashboard.contact_name_key(o.primarycontactname))
              AND NOT EXISTS (SELECT 1 FROM bd_dashboard.excluded_contact_patterns xp WHERE bd_dashboard.contact_name_key(o.primarycontactname) LIKE xp.pattern)),
  'due', (SELECT json_agg(json_build_array(v.opptyid, x.due - date '1970-01-01'))
          FROM bd_dashboard.v_opps v JOIN contactpoint.opportunities o ON o.opptyid = v.opptyid
          CROSS JOIN LATERAL (SELECT CASE WHEN (o.custom_fields->>'Due Date') ~ '^\\d{13}$'
            THEN (to_timestamp((o.custom_fields->>'Due Date')::bigint / 1000.0) AT TIME ZONE 'UTC')::date END AS due) x
          WHERE v.stagename = 'Follow-up At a Later Time' AND v.opp_status = 'open' AND x.due IS NOT NULL
            AND EXISTS (SELECT 1 FROM bd_dashboard.shop_dim sd WHERE sd.shop = v.shop)),
  'calls', (SELECT json_agg(json_build_array(coalesce(r.to_shop, c.shop),
              (c.date_added AT TIME ZONE 'America/Denver')::date - date '1970-01-01',
              c.overall_score, c.rapport_score, c.diagnosis_score, c.cash_score, c.care_score, c.communication_score, c.closing_score))
            FROM contactpoint.v_call_scores c LEFT JOIN bd_dashboard.shop_rollup r ON r.from_shop = c.shop
            WHERE c.scorable AND c.date_added IS NOT NULL),
  'shops', (SELECT json_agg(json_build_object('shop',shop,'shop_name',shop_name,'region',region,'geography',geography,
              'rvp',rvp,'director',director,'bdm',bdm,'acquisition_date',acquisition_date) ORDER BY shop) FROM bd_dashboard.shop_dim),
  'budget', (SELECT json_agg(json_build_array(shop, to_char(budget_month,'YYYY-MM'), adds_budget)) FROM bd_dashboard.shop_budget),
  'roster', (SELECT json_agg(json_build_array(shop, rep, label, guess, confidence, to_char(month_from,'YYYY-MM'), to_char(month_to,'YYYY-MM')) ORDER BY shop, month_from) FROM bde_dashboard.rep_roster)
)::text AS payload`;

// Commission settings for the Commission tab (rates are pay data: this route is the one to lock down per rep).
export const COMM_SQL = `SELECT json_build_object('generatedAt', now(),
  'rates', (SELECT coalesce(json_agg(json_build_array(rep, rate, to_char(effective_from,'YYYY-MM-DD'), to_char(effective_to,'YYYY-MM-DD')) ORDER BY rep, effective_from), '[]'::json) FROM bde_dashboard.comm_rates),
  'config', (SELECT coalesce(json_object_agg(key, value), '{}'::json) FROM bde_dashboard.comm_config))::text`;

// Parity check: independent SQL for YTD signups, opportunities, time to sale and response time.
export const PARITY_SQL = `WITH w AS (SELECT date_trunc('year', (now() AT TIME ZONE 'America/Denver'))::date a, (now() AT TIME ZONE 'America/Denver')::date b),
o AS (SELECT v.shop, v.created_dt, v.signed_dt, v.is_signup, f.minutes_to_first_touch ft, f.prior_touch_flag pf, f.bulk_import_day bk FROM bd_dashboard.v_opps v LEFT JOIN bd_dashboard.mv_first_touch f ON f.opptyid=v.opptyid WHERE v.created_dt IS NOT NULL AND EXISTS (SELECT 1 FROM bd_dashboard.shop_dim d WHERE d.shop=v.shop)),
el AS (SELECT o.shop, o.ft FROM o, w WHERE o.created_dt BETWEEN w.a AND w.b AND o.ft >= 1 AND coalesce(o.pf,0)=0 AND coalesce(o.bk,0)=0 AND NOT (o.is_signup AND o.signed_dt < o.created_dt)),
cap AS (SELECT least(4320, (array_agg(ft ORDER BY ft))[floor(0.95*(count(*)-1))::int+1]) c FROM el),
r AS (SELECT shop, percentile_cont(0.5) WITHIN GROUP (ORDER BY least(ft, (SELECT c FROM cap))) resp FROM el GROUP BY shop)
SELECT json_agg(x) FROM (SELECT d.shop,
 count(o.shop) FILTER (WHERE o.is_signup AND o.signed_dt BETWEEN w.a AND w.b) sig,
 count(o.shop) FILTER (WHERE o.created_dt BETWEEN w.a AND w.b) opp,
 percentile_cont(0.5) WITHIN GROUP (ORDER BY (o.signed_dt - o.created_dt)) FILTER (WHERE o.is_signup AND o.signed_dt BETWEEN w.a AND w.b AND o.signed_dt > o.created_dt) tts,
 (SELECT resp FROM r WHERE r.shop=d.shop) resp
FROM bd_dashboard.shop_dim d CROSS JOIN w LEFT JOIN o ON o.shop=d.shop GROUP BY d.shop) x`;
