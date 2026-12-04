import { Ajv } from 'ajv';
import { journeyInstructions, journeyObjectives, journeyTones, type JourneyContent, type JourneyRequest } from '../../../shared/journeys.ts';
import { ApiError } from '../http.ts';

const text = { type: 'string', minLength: 1, maxLength: 400 };
const list = { type: 'array', items: text, maxItems: 6 };
const object = (properties: Record<string, unknown>) => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});
const channel = { type: 'string', enum: ['email', 'sms'] };
const objective = { type: 'string', enum: [...journeyObjectives] };
const step = object({
  title: text, day: { type: 'integer', minimum: 1, maximum: 30 }, channel,
  actionObjective: text, subject: { type: 'string', maxLength: 100 },
  message: { type: 'string', minLength: 1, maxLength: 600 },
  offeringIds: { type: 'array', items: { type: 'string' }, maxItems: 2 },
  reasoning: text, followUp: text,
});

export const journeySchema = object({
  title: text, objective, audienceSummary: text, insights: list, strategy: text, nextAction: text,
  steps: { type: 'array', items: step, minItems: 2, maxItems: 5 },
  assumptions: list, missingInformation: list, warnings: list,
});

const ajv = new Ajv();
const isJourney = ajv.compile<JourneyContent>(journeySchema);
const legacyRequest = object({
  scenario: { const: 'fictional' }, objective, channel, duration: { type: 'integer', minimum: 7, maximum: 30 },
  tone: { type: 'string', enum: [...journeyTones] },
});
const identifier={type:'string',pattern:'^[A-Za-z0-9_-]{1,100}$'};
const isRequest = ajv.compile<JourneyRequest>({ ...legacyRequest,properties:{
  ...legacyRequest.properties,
  audience:object({type:{enum:['customer','segment']},id:identifier}),
  frequency:{type:'integer',minimum:1,maximum:29},
  instruction:{enum:[...journeyInstructions]},
  regenerate:object({draftId:identifier,stepId:identifier,revision:{type:'integer',minimum:1}}),
}});

export function readJourneyRequest(value: unknown): JourneyRequest {
  if (typeof value === 'object' && value && ('customerId' in value || 'segmentId' in value || ('scenario' in value && value.scenario !== 'fictional'))) {
    throw new ApiError(422, 'AI_PRIVACY_BLOCKED', 'Choose the fictional scenario. CRM audiences cannot be sent to Gemini.');
  }
  if (!isRequest(value)) {
    throw new ApiError(400, 'AI_INVALID_INPUT', 'Choose a fictional scenario, objective, channel, tone, and duration from 7 to 30 days.');
  }
  if (value.frequency !== undefined && value.frequency >= value.duration) {
    throw new ApiError(400,'AI_INVALID_INPUT','Choose a communication interval shorter than the journey duration.');
  }
  return value;
}

const isSavedJourney = ajv.compile<JourneyContent>({
  ...journeySchema,properties:{...journeySchema.properties,steps:{...journeySchema.properties.steps as object,minItems:1}},
});

export function validateJourney(raw: string, request: JourneyRequest, eligible: Set<string>, minimumGap: number, editing = false) {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { throw new ApiError(502, 'AI_INVALID_JSON', 'Gemini returned invalid JSON. No draft was saved.'); }
  const validate = editing ? isSavedJourney : isJourney;
  if (!validate(parsed)) throw new ApiError(editing ? 422 : 502, 'AI_INVALID_STRUCTURE',
    editing ? 'Check each step’s send day, subject, and message before saving.' : 'Gemini returned an incomplete or unsupported draft.');
  const reject = (message: string): never => { throw new ApiError(editing ? 422 : 502, 'AI_GUARDRAIL', message); };
  if (parsed.objective !== request.objective) reject('The draft did not match the requested objective.');
  let previous: number | undefined;
  for (const action of parsed.steps) {
    if (action.channel !== request.channel) reject('The draft used a channel without verified consent.');
    if (action.day > request.duration) reject('A step fell outside the requested campaign duration.');
    if (previous !== undefined && action.day - previous < minimumGap) reject('Steps exceed the permitted communication frequency.');
    if (action.offeringIds.some(id => !eligible.has(id))) reject('An offering failed deterministic eligibility checks.');
    if (new Set(action.offeringIds).size !== action.offeringIds.length) reject('The draft repeated an offering reference within one step.');
    if ((action.channel === 'sms' && (action.subject || action.message.length > 160)) ||
        (action.channel === 'email' && !action.subject.trim()) || !action.message.trim()) reject('A step used invalid message formatting.');
    previous = action.day;
  }
  const commercialClaim = /\b(discount\w*|coupon\w*|promo\w*|percent|saving\w*|off|free|deal\w*|rebate\w*|complimentary|no[- ]charge|on the house|waiv\w*\s+(?:the\s+)?fee)\b|[%$€£]/i;
  if (commercialClaim.test(JSON.stringify(parsed))) reject('The draft contained a possible unauthorized offer or price claim.');
  return parsed;
}
