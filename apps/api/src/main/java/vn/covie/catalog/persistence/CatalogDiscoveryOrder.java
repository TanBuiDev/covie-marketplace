package vn.covie.catalog.persistence;

/** Default editorial discovery, based on current eligible supply. Never claims customer engagement.
 * Keep wide offer rows out of the ordered windows, and look up media only AFTER slicing.
 * Freshness competes inside each lane; it is not a global score that a batch can dominate.
 */
final class CatalogDiscoveryOrder {
    private CatalogDiscoveryOrder() {}

    static String numberedSql(boolean scopedCategory, String mediaColumns, String mediaJoin) {
        // In a category browse, immediate children are the lanes; direct assignments stay in a
        // separate lane. In the whole marketplace the taxonomy roots are lanes, not every leaf.
        String laneStart = scopedCategory ? "parent_id = :categoryId" : "parent_id is null";
        return """
                , lanes(id, lane) as (
                    select id, id from categories where %s
                    union
                    select c.id, parent.lane from categories c join lanes parent on c.parent_id = parent.id
                ), lane_items as (
                    select e.item_id, e.merchant_id, e.in_stock, e.created_at, e.item_type, e.listing_kind,
                           coalesce(l.lane, e.primary_category_id) as lane,
                           (e.in_stock and e.created_at <= cast(:discoveryAsOf as timestamptz) - interval '720 hours') as mature
                    from eligible e left join lanes l on l.id = e.primary_category_id
                ), cohorts as (
                    select c.*,
                           row_number() over (partition by in_stock, lane, merchant_id, item_type, listing_kind, mature
                                              order by created_at desc, item_id desc) as pos,
                           count(*) filter (where mature) over cell as mature_count,
                           count(*) filter (where not mature) over cell as newer_count
                    from lane_items c
                    window cell as (partition by in_stock, lane, merchant_id, item_type, listing_kind)
                ), cell_rounds as (
                    -- Interleave three newer with one 30-day-old available offer in this same
                    -- lane, seller and type; exhausted or absent cohorts immediately backfill.
                    select item_id, merchant_id, in_stock, created_at, lane,
                           case when mature then pos + least(3*pos, newer_count)
                                else pos + least((pos-1)/3, mature_count) end as cell_seq
                    from cohorts
                ), merchant_rounds as (
                    select c.*, row_number() over (
                        partition by c.in_stock, c.merchant_id
                        order by c.cell_seq, c.created_at desc, c.item_id desc
                    ) as seller_seq
                    from cell_rounds c
                ), category_rounds as (
                    select m.*, row_number() over (
                        partition by m.in_stock, m.lane
                        order by m.seller_seq, m.created_at desc, m.item_id desc
                    ) as lane_seq
                    from merchant_rounds m
                ), totals as (select count(*) as total_items from eligible),
                keys as (
                    select item_id, in_stock, lane_seq, seller_seq, created_at from category_rounds
                    order by in_stock desc, lane_seq, seller_seq, created_at desc, item_id desc
                    limit :pageSize
                    offset (select least(:requestedOffset,greatest(total_items-1,0)/:pageSize*:pageSize) from totals)
                )
                select totals.total_items, p.*, %s
                from totals left join keys k on true left join eligible p on p.item_id=k.item_id
                %s
                order by k.in_stock desc, k.lane_seq, k.seller_seq, k.created_at desc, k.item_id desc
                """.formatted(laneStart, mediaColumns, mediaJoin);
    }
}
