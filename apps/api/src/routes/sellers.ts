import { Router } from 'express';
import { query } from '../db.js';
import { AppError } from '../middleware/errorHandler.js';

export const sellersRouter = Router();

sellersRouter.get('/:id', async (req, res, next) => {
  try {
    const sellerId = String(req.params.id ?? '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sellerId)) {
      throw new AppError(400, 'INVALID_SELLER_ID', 'Invalid seller storefront ID.');
    }

    const sellerRes = await query<{
      id: string;
      display_name: string;
      verification_status: string;
      created_at: Date;
      district_name: string | null;
    }>(
      `SELECT u.id, up.display_name, u.verification_status, u.created_at, d.name AS district_name
       FROM users u
       INNER JOIN user_profiles up ON up.user_id = u.id
       LEFT JOIN districts d ON d.id = up.district_id
       WHERE u.id = $1::uuid`,
      [sellerId]
    );

    const seller = sellerRes.rows[0];
    if (!seller) {
      throw new AppError(404, 'SELLER_NOT_FOUND', 'Seller storefront not found.');
    }

    const statsRes = await query<{
      completed_sales: string;
      review_count: string;
      positive_reviews: string;
      avg_rating: string | null;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('delivered', 'completed'))::text AS completed_sales,
         COUNT(*) FILTER (WHERE buyer_review_rating IS NOT NULL)::text AS review_count,
         COUNT(*) FILTER (WHERE buyer_review_rating >= 4)::text AS positive_reviews,
         ROUND(AVG(buyer_review_rating)::numeric, 2)::text AS avg_rating
       FROM orders
       WHERE seller_id = $1::uuid`,
      [sellerId]
    );
    const stats = statsRes.rows[0];
    const reviewCount = Number(stats?.review_count ?? 0);
    const positiveReviews = Number(stats?.positive_reviews ?? 0);
    const positivePercent = reviewCount > 0 ? Math.round((positiveReviews / reviewCount) * 100) : 100;

    const reviewsRes = await query<{
      id: string;
      order_number: string;
      buyer_review_rating: number;
      buyer_review_comment: string;
      reviewed_at: Date;
      buyer_name: string;
    }>(
      `SELECT o.id, o.order_number, o.buyer_review_rating, o.buyer_review_comment, o.reviewed_at,
              COALESCE(bp.display_name, 'Verified Buyer') AS buyer_name
       FROM orders o
       LEFT JOIN user_profiles bp ON bp.user_id = o.buyer_id
       WHERE o.seller_id = $1::uuid AND o.buyer_review_rating IS NOT NULL
       ORDER BY o.reviewed_at DESC
       LIMIT 20`,
      [sellerId]
    );

    const listingsRes = await query<{
      id: string;
      slug: string;
      title: string;
      condition: string;
      listing_type: string;
      price_ngwee: string;
      current_bid_ngwee: string | null;
      starting_bid_ngwee: string | null;
      inspection_eligible: boolean;
      district_name: string;
      category_name: string;
      primary_image_url: string | null;
    }>(
      `SELECT l.id, l.slug, l.title, l.condition, l.listing_type, l.price_ngwee::text,
              l.current_bid_ngwee::text, l.starting_bid_ngwee::text, l.inspection_eligible,
              d.name AS district_name, c.name AS category_name,
              (SELECT m.url FROM listing_media m WHERE m.listing_id = l.id ORDER BY m.sort_order ASC LIMIT 1) AS primary_image_url
       FROM listings l
       INNER JOIN districts d ON d.id = l.district_id
       INNER JOIN categories c ON c.id = l.category_id
       WHERE l.seller_id = $1::uuid AND l.status = 'active'
       ORDER BY l.published_at DESC NULLS LAST
       LIMIT 24`,
      [sellerId]
    );

    res.json({
      success: true,
      message: 'Seller storefront retrieved.',
      correlationId: req.correlationId,
      data: {
        seller: {
          id: seller.id,
          displayName: seller.display_name,
          identityVerified: seller.verification_status === 'verified_active',
          districtName: seller.district_name ?? 'North-Western Province',
          memberSince: seller.created_at,
        },
        reputation: {
          completedSales: Number(stats?.completed_sales ?? 0),
          reviewCount,
          positivePercent,
          averageRating: stats?.avg_rating ? Number(stats.avg_rating) : null,
        },
        reviews: reviewsRes.rows.map((r) => ({
          id: r.id,
          orderNumber: r.order_number,
          rating: r.buyer_review_rating,
          comment: r.buyer_review_comment,
          buyerName: r.buyer_name,
          reviewedAt: r.reviewed_at,
        })),
        listings: listingsRes.rows.map((l) => ({
          id: l.id,
          slug: l.slug,
          title: l.title,
          condition: l.condition,
          listingType: l.listing_type,
          priceNgwee: Number(l.price_ngwee),
          currentBidNgwee: l.current_bid_ngwee ? Number(l.current_bid_ngwee) : null,
          startingBidNgwee: l.starting_bid_ngwee ? Number(l.starting_bid_ngwee) : null,
          inspectionEligible: l.inspection_eligible,
          districtName: l.district_name,
          categoryName: l.category_name,
          primaryImageUrl: l.primary_image_url,
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});
