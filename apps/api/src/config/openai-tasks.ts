/**
 * Per-task OpenAI model and reasoning effort.
 *
 * Checked against OpenAI's model pages on 4 Dec 2026: gpt-6.2-sol and
 * gpt-6.2-astra accept low|medium|high|xhigh|max and reject `none`;
 * gpt-6.1-terra and gpt-6-luna also accept `none`. An effort a model rejects
 * is corrected here (to `low`) once at startup, so no request is ever sent
 * with it.
 */
export type ReasoningEffort = 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type OpenAiTask = 'alt_text' | 'seo' | 'content' | 'longform' | 'default';

export interface OpenAiTaskConfig {
  model: string;
  effort: ReasoningEffort;
}

const NO_NONE_EFFORT_RE = /^gpt-6\.2-(sol|astra)(-|$)/i;
const OPENAI_ID_RE = /^(gpt-|o[0-9]|chatgpt)/i;
const LEGACY_RE = /^gpt-(3|4)/i;

export const OPENAI_FALLBACK_MODEL = 'gpt-6.1-terra';

/** True for models that refuse reasoning_effort = none. */
export function rejectsNoneEffort(model: string): boolean {
  return NO_NONE_EFFORT_RE.test(model.trim());
}

/** gpt-3.x / gpt-4.x take temperature and no reasoning_effort at all. */
export function isLegacyOpenAiChatModel(model: string): boolean {
  return LEGACY_RE.test(model.trim());
}

/** The effort to send for this model: `none` becomes `low` where the model rejects it. */
export function effortFor(model: string, effort: ReasoningEffort): ReasoningEffort {
  return effort === 'none' && rejectsNoneEffort(model) ? 'low' : effort;
}

export interface OpenAiTaskEnv {
  OPENAI_MODEL: string;
  OPENAI_REASONING_EFFORT: ReasoningEffort;
  OPENAI_ALT_MODEL: string;
  OPENAI_ALT_EFFORT: ReasoningEffort;
  OPENAI_SEO_MODEL: string;
  OPENAI_SEO_EFFORT: ReasoningEffort;
  OPENAI_CONTENT_MODEL: string;
  OPENAI_CONTENT_EFFORT: ReasoningEffort;
  OPENAI_LONGFORM_MODEL: string;
  OPENAI_LONGFORM_EFFORT: ReasoningEffort;
}

/**
 * Resolves the five task configs. `problems` lists every correction made
 * (a non-OpenAI model id, an effort the model rejects) for the startup log.
 */
export function buildOpenAiTasks(env: OpenAiTaskEnv): { tasks: Record<OpenAiTask, OpenAiTaskConfig>; problems: string[] } {
  const problems: string[] = [];
  const one = (name: string, modelRaw: string, effortRaw: ReasoningEffort): OpenAiTaskConfig => {
    let model = (modelRaw ?? '').trim();
    if (!OPENAI_ID_RE.test(model)) {
      problems.push(`${name} model "${model}" is not an OpenAI model id; using ${OPENAI_FALLBACK_MODEL}`);
      model = OPENAI_FALLBACK_MODEL;
    }
    const effort = effortFor(model, effortRaw);
    if (effort !== effortRaw) problems.push(`${name}: ${model} does not accept reasoning effort "${effortRaw}"; using "${effort}"`);
    return { model, effort };
  };
  return {
    tasks: {
      alt_text: one('OPENAI_ALT', env.OPENAI_ALT_MODEL, env.OPENAI_ALT_EFFORT),
      seo: one('OPENAI_SEO', env.OPENAI_SEO_MODEL, env.OPENAI_SEO_EFFORT),
      content: one('OPENAI_CONTENT', env.OPENAI_CONTENT_MODEL, env.OPENAI_CONTENT_EFFORT),
      longform: one('OPENAI_LONGFORM', env.OPENAI_LONGFORM_MODEL, env.OPENAI_LONGFORM_EFFORT),
      default: one('OPENAI', env.OPENAI_MODEL, env.OPENAI_REASONING_EFFORT),
    },
    problems,
  };
}
