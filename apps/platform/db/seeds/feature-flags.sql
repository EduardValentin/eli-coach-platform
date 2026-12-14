INSERT INTO app.feature_flags (name, enabled, description)
VALUES (
  'WAITLIST_MODE',
  true,
  'Controls pre-launch waitlist mode for the public landing page.'
)
ON CONFLICT (name) DO NOTHING;

INSERT INTO app.feature_flags (name, enabled, description)
VALUES (
  'STORE_PAID_PRODUCTS',
  false,
  'Offers paid products in the digital store; payments must also be configured.'
)
ON CONFLICT (name) DO NOTHING;
