import express from 'express';
import helmet from 'helmet';
import type { DatabaseSync } from 'node:sqlite';
import { createHealthRouter } from '../routes/health.ts';
import { createWorkspaceRouter } from '../routes/workspace.ts';
import { createCustomersRouter } from '../routes/customers.ts';
import { createOfferingsRouter } from '../routes/offerings.ts';
import { createSegmentsRouter } from '../routes/segments.ts';
import { createReportingRouter } from '../routes/reporting.ts';
import { createCampaignsRouter } from '../routes/campaigns.ts';
import { createAiJourneysRouter } from '../routes/ai-journeys.ts';
import type { JourneyProvider } from './ai/provider.ts';
import { ApiError, errorHandler } from './http.ts';

export function createApp(database: DatabaseSync, aiProvider?: JourneyProvider) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', createHealthRouter(database));
  app.use('/api', createWorkspaceRouter(database));
  app.use('/api', createCampaignsRouter(database));
  app.use('/api', createReportingRouter(database));
  app.use('/api', createCustomersRouter(database));
  app.use('/api', createOfferingsRouter(database));
  app.use('/api', createSegmentsRouter(database));
  if (aiProvider) app.use('/api', createAiJourneysRouter(database, aiProvider));
  app.use((_request, _response, next) => {
    next(new ApiError(404, 'NOT_FOUND', 'This endpoint does not exist.'));
  });
  app.use(errorHandler);
  return app;
}
