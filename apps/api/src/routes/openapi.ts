import { Router } from 'express';

export const openapiRouter = Router();

const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'ZamBid Marketplace & SecureTrade API',
    version: '1.0.0-m1',
    description:
      'Versioned REST API for ZamBid (Solwezi & North-Western Province pilot). All monetary amounts use ZMW integer minor units (ngwee).',
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/health': { get: { summary: 'Service & PostGIS health check' } },
    '/geography/districts': { get: { summary: 'List admin-managed districts and rollout phases' } },
    '/geography/pickup-points': { get: { summary: 'List approved public pickup & inspection counters' } },
    '/categories': { get: { summary: 'List active marketplace categories and moderation flags' } },
    '/listings': {
      get: { summary: 'Browse and search public active listings (no private contacts or residential coords)' },
      post: { summary: 'Submit a new listing (requires verified seller + all SecureTrade checks passed)' },
    },
    '/listings/{idOrSlug}': { get: { summary: 'Get public listing detail and fee estimate' } },
    '/auth/register': { post: { summary: 'Register an adult (18+) applicant account' } },
    '/auth/login': { post: { summary: 'Sign in with E.164 phone or email and password' } },
    '/auth/refresh': { post: { summary: 'Rotate refresh token and issue new access token' } },
    '/auth/logout': { post: { summary: 'Revoke active session and clear cookies' } },
    '/auth/me': { get: { summary: 'Get authenticated user profile and scoped roles' } },
    '/verification/status': { get: { summary: 'Inspect independent SecureTrade verification gates and trading eligibility' } },
    '/policy/fees/preview': { get: { summary: 'Calculate deterministic ZMW ngwee fee breakdown' } },
    '/policy/flags': { get: { summary: 'Inspect platform feature flags and external approval posture' } },
  },
};

openapiRouter.get('/', (_req, res) => {
  res.json(openApiSpec);
});
