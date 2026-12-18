-- Flat ₹ discount on retail HQ coupon (percent OR amount at create time)
ALTER TABLE "manufacture"."retail_discount_codes"
ADD COLUMN IF NOT EXISTS "discount_amount" DECIMAL(14, 2);
