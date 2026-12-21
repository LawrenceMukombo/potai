-- Migration 0013: Update default brand identity to Potai (Kaonde: "Buy") — Additive & Safe

UPDATE site_settings
SET brand_name = 'Potai',
    brand_primary_word = 'Pot',
    brand_accent_word = 'ai',
    tagline = 'SecureTrade Zambia',
    support_email = 'support@potai.co.zm',
    updated_at = NOW()
WHERE id = 'default' AND brand_name = 'ZamBid';
