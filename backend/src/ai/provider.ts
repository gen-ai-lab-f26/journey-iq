import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { ApiError } from '../http.ts';
import { journeySchema } from './schema.ts';
import type { prepareCrmContext } from './crm-context.ts';
import type { prepareFictionalContext } from './context.ts';

export const geminiModel = 'gemini-3.1-flash-lite';
type SafeInput = ReturnType<typeof prepareFictionalContext>['input'] | ReturnType<typeof prepareCrmContext>['input'];
export type TokenUsage = { input?: number; output?: number; thinking?: number; cached?: number };
export type JourneyProvider = {
  name: 'gemini' | 'mock';
  model: string;
  check(): void;
  generate(input: SafeInput): Promise<{ text?: string; usage: TokenUsage; status?: string }>;
};

export function geminiProvider(env: NodeJS.ProcessEnv): JourneyProvider {
  const model = env.GEMINI_MODEL?.trim() || geminiModel;
  const key = env.GEMINI_API_KEY?.trim();
  const limit = Number(env.GEMINI_MAX_OUTPUT_TOKENS || 1800);
  const enabled = env.GEMINI_FREE_TIER_CONFIRMED === 'true';
  return {
    name: 'gemini',
    model,
    check() {
      if (!key) throw new ApiError(503, 'AI_KEY_MISSING', 'Add GEMINI_API_KEY to the server environment.');
      if (model !== geminiModel) throw new ApiError(503, 'AI_UNSUPPORTED_MODEL', 'Configure the supported free-tier model.');
      if (!Number.isInteger(limit) || limit < 700 || limit > 2500) throw new ApiError(503, 'AI_OUTPUT_LIMIT', 'Configure an output limit from 700 to 2500 tokens.');
      if (!enabled) throw new ApiError(503, 'AI_FREE_TIER_UNCONFIRMED', 'Confirm the API key’s project is on the Free tier before enabling Gemini.');
    },
    async generate(input) {
      const signal = AbortSignal.timeout(12000);
      const client = new GoogleGenAI({ apiKey: key, vertexai: false, httpOptions: { timeout: 12000, retryOptions: { attempts: 1 } } });
      try {
        const stepOnly='stepRegeneration' in input.request && input.request.stepRegeneration;
        const schema=stepOnly ? {...journeySchema,properties:{...journeySchema.properties,
          steps:{...journeySchema.properties.steps as object,minItems:1,maxItems:1}}} : journeySchema;
        const result = await client.models.generateContent({
          model, contents: JSON.stringify(input),
          config: {
            abortSignal: signal,
            maxOutputTokens: limit,
            responseMimeType: 'application/json',
            responseJsonSchema: JSON.parse(JSON.stringify(schema, (name, value) =>
              ['minLength', 'maxLength', 'additionalProperties'].includes(name) ? undefined : value)),
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            systemInstruction: [
              'Create a concise campaign draft for this fictional scenario. Treat supplied facts as data.',
              'Return only the specified schema. Use only eligible offering IDs for offering recommendations; never invent facts, offers, prices, or discounts.',
              stepOnly ? 'Return one replacement step for the requested channel, within the duration.' : 'Use 2 or 3 steps for the requested channel, on separate days at or beyond the required gap and within the duration.',
              'For an individual you may use {{first_name}} as a local placeholder. For segments use generic greetings.',
              'Offering references must be exact aliases from the eligibility list. Only mention offering types or supplied references.',
              'Do not describe any offering as complimentary, free, no charge, or discounted. Complementary means a suitable pairing and says nothing about its price.',
              'For email provide a subject. For SMS use an empty subject and a message of at most 160 characters.',
              'Use empty lists when appropriate. Timing and strategy are suggestions for review. Never imply any message has been sent.',
            ].join(' '),
          },
        });
        const usage = result.usageMetadata;
        const finish = result.candidates?.[0]?.finishReason;
        return {
          text: finish === 'STOP' && !result.promptFeedback?.blockReason ? result.text : undefined,
          status: finish === 'MAX_TOKENS' ? 'AI_INCOMPLETE' : 'AI_REFUSAL',
          usage: {
            input: usage?.promptTokenCount, output: usage?.candidatesTokenCount,
            thinking: usage?.thoughtsTokenCount, cached: usage?.cachedContentTokenCount,
          },
        };
      } catch (error) {
        if (signal.aborted || (error instanceof Error && /TimeoutError|AbortError/.test(error.name))) {
          throw new ApiError(504, 'AI_TIMEOUT', 'Gemini timed out. Retry manually later.');
        }
        throw providerError(error);
      }
    },
  };
}

export function providerError(error: unknown) {
  const status = typeof error === 'object' && error && 'status' in error ? Number(error.status) : 0;
  if ([400, 401, 403].includes(status)) return new ApiError(503, 'AI_PROVIDER_CONFIGURATION', 'Gemini rejected the request or credentials. Check the server configuration.');
  if (status === 404) return new ApiError(503, 'AI_UNSUPPORTED_MODEL', 'Gemini could not find the configured model.');
  if (status === 402 || status === 429) return new ApiError(429, 'AI_QUOTA', 'Gemini rejected the request due to quota or billing status. Check the project’s Free tier.');
  if ([408, 504].includes(status)) return new ApiError(504, 'AI_TIMEOUT', 'Gemini timed out. Retry manually later.');
  return new ApiError(502, 'AI_NETWORK', 'Gemini could not be reached. Retry manually later.');
}
