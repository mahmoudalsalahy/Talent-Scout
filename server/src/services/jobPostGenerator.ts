import { config } from "../config/env";

export type JobPostGenerationInput = {
  prompt: string;
  jobLevel?: string;
  employmentType?: string;
  industry?: string;
  locationHint?: string;
  salaryMinHint?: number | null;
  salaryMaxHint?: number | null;
};

export type GeneratedJobPostDraft = {
  title: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  location: string;
  salaryMin: number | null;
  salaryMax: number | null;
};

const GEMINI_API_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const GENERATION_MAX_ATTEMPTS = 2;
const PROVIDER_QUOTA_COOLDOWN_MS = 30 * 1000;
type JobPostProviderName = "qwen" | "gemini" | "deepseek" | "glm" | "openrouter" | "groq";
type OpenAICompatibleJobPostProvider = Exclude<JobPostProviderName, "gemini">;

const providerQuotaCooldownUntilTs: Record<JobPostProviderName, number> = {
  qwen: 0,
  gemini: 0,
  deepseek: 0,
  glm: 0,
  openrouter: 0,
  groq: 0,
};

export class JobPostGenerationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = "JobPostGenerationError";
    this.statusCode = statusCode;
  }
}

function asTrimmedString(value: unknown) {
  if (typeof value !== "string") return "";
  return value.trim();
}

function normalizeStringList(value: unknown, maxItems: number) {
  if (Array.isArray(value)) {
    const normalized = value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean);
    return Array.from(new Set(normalized)).slice(0, maxItems);
  }

  if (typeof value === "string") {
    return Array.from(
      new Set(
        value
          .split(/[\n,]/)
          .map((item) => item.trim())
          .filter(Boolean)
      )
    ).slice(0, maxItems);
  }

  return [] as string[];
}

function normalizeNullableSalary(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

function getProviderLabel(provider: JobPostProviderName) {
  return provider === "qwen" ? "Qwen" : provider === "deepseek" ? "DeepSeek" : provider === "glm" ? "GLM" : provider === "openrouter" ? "OpenRouter" : provider === "groq" ? "Groq" : "Gemini";
}

function getOpenAICompatibleProviderConfig(provider: OpenAICompatibleJobPostProvider) {
  if (provider === "qwen") {
    return {
      endpoint: config.qwenApiBaseUrl.trim(),
      model: config.jobPostModel.trim() || "qwen-plus",
    };
  }

  if (provider === "deepseek") {
    return {
      endpoint: config.deepseekApiBaseUrl.trim(),
      model: config.jobPostModel.trim() || "deepseek-chat",
    };
  }

  if (provider === "glm") {
    return {
      endpoint: config.glmApiBaseUrl.trim(),
      model: config.jobPostModel.trim() || "glm-4",
    };
  }

  if (provider === "groq") {
    return {
      endpoint: config.groqApiBaseUrl.trim(),
      model: config.jobPostModel.trim() || config.groqModel.trim() || "qwen/qwen3-32b",
    };
  }

  return {
    endpoint: config.openrouterApiBaseUrl.trim(),
    model: config.jobPostModel.trim() || "google/gemini-2.5-flash",
  };
}

function extractProviderErrorMessage(provider: JobPostProviderName, status: number, body: unknown) {
  const providerLabel = getProviderLabel(provider);
  if (status === 402) {
    return `${providerLabel} billing error: insufficient balance for this API key.`;
  }

  if (status === 429) {
    return `${providerLabel} quota exceeded. Check plan, billing, and usage limits for this API key.`;
  }

  if (status === 401 || status === 403) {
    return `${providerLabel} API key is invalid or does not have access to the requested model.`;
  }

  if (body && typeof body === "object" && !Array.isArray(body)) {
    const error = (body as { error?: { message?: unknown } }).error;
    if (error && typeof error.message === "string" && error.message.trim()) {
      return `${providerLabel} request failed (${status}): ${error.message}`;
    }
  }

  if (typeof body === "string" && body.trim()) {
    return `${providerLabel} request failed (${status}): ${body}`;
  }

  return `${providerLabel} request failed with status ${status}`;
}

function getDefaultTitleFromPrompt(prompt: string) {
  const cleaned = prompt.replace(/\s+/g, " ").trim();
  if (!cleaned) return "Generated Job Title";

  const firstSegment = cleaned.split(/[,\n]/)[0]?.trim() || cleaned;
  const stripped = firstSegment
    .replace(/^(we are looking for|looking for|hiring|need|seeking)\s+/i, "")
    .replace(/\b(with|has)\b.*$/i, "")
    .trim();

  if (stripped && stripped.length <= 80) {
    return stripped;
  }

  if (cleaned.length <= 80) return cleaned;
  return `${cleaned.slice(0, 77).trimEnd()}...`;
}

type PromptSignals = {
  roleTitle: string;
  yearsExperience: number | null;
  location: string;
  salaryMin: number | null;
  salaryMax: number | null;
  skillHints: string[];
};

function parseLooseNumber(value: string) {
  const normalized = value.toLowerCase().replace(/,/g, "").trim();
  if (!normalized) return null;
  const multiplier = normalized.endsWith("k") ? 1000 : 1;
  const raw = multiplier === 1000 ? normalized.slice(0, -1) : normalized;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return null;
  return parsed * multiplier;
}

const CITY_TO_COUNTRY: Record<string, string> = {
  cairo: "Egypt",
  alexandria: "Egypt",
  giza: "Egypt",
  "new cairo": "Egypt",
  riyadh: "Saudi Arabia",
  jeddah: "Saudi Arabia",
  dubai: "United Arab Emirates",
  "abu dhabi": "United Arab Emirates",
  doha: "Qatar",
  amman: "Jordan",
  beirut: "Lebanon",
  "san francisco": "United States",
  "new york": "United States",
  chicago: "United States",
  boston: "United States",
  seattle: "United States",
  austin: "United States",
  london: "United Kingdom",
  manchester: "United Kingdom",
  birmingham: "United Kingdom",
  paris: "France",
  berlin: "Germany",
  munich: "Germany",
  madrid: "Spain",
  barcelona: "Spain",
  rome: "Italy",
  milan: "Italy",
  amsterdam: "Netherlands",
  brussels: "Belgium",
  zurich: "Switzerland",
  vienna: "Austria",
  stockholm: "Sweden",
  oslo: "Norway",
  copenhagen: "Denmark",
  dublin: "Ireland",
  toronto: "Canada",
  vancouver: "Canada",
  montreal: "Canada",
  sydney: "Australia",
  melbourne: "Australia",
  singapore: "Singapore",
  tokyo: "Japan",
  osaka: "Japan",
  seoul: "South Korea",
  mumbai: "India",
  delhi: "India",
  bengaluru: "India",
  "sao paulo": "Brazil",
  "mexico city": "Mexico",
  istanbul: "Turkey",
};

function inferCountryFromCity(city: string) {
  const key = city
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();
  return CITY_TO_COUNTRY[key] || "";
}

function normalizeLocationFormat(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";

  if (/(^|\s)(remote|hybrid|on-site|onsite)($|\s)/i.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.includes(",")) {
    const parts = trimmed
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    if (parts.length >= 2) {
      const cityPart = parts[0];
      const countryPart = parts[parts.length - 1];
      if (/^country$/i.test(countryPart)) {
        const inferredCountry = inferCountryFromCity(cityPart);
        if (inferredCountry) {
          parts[parts.length - 1] = inferredCountry;
        }
      }
    }

    return parts.join(", ");
  }

  const inferredCountry = inferCountryFromCity(trimmed);
  if (inferredCountry) {
    return `${trimmed}, ${inferredCountry}`;
  }

  return `${trimmed}, Country`;
}

function mergeUniqueStrings(primary: string[], secondary: string[], maxItems: number) {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const source of [primary, secondary]) {
    for (const item of source) {
      const trimmed = item.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
      if (result.length >= maxItems) {
        return result;
      }
    }
  }

  return result;
}

function extractSkillHints(prompt: string) {
  const skillsCatalog: Array<{ pattern: RegExp; skill: string }> = [
    { pattern: /\bpython\b/i, skill: "Python" },
    { pattern: /\bjava\b/i, skill: "Java" },
    { pattern: /\bjavascript\b|\bjs\b/i, skill: "JavaScript" },
    { pattern: /\btypescript\b|\bts\b/i, skill: "TypeScript" },
    { pattern: /\breact\b/i, skill: "React" },
    { pattern: /\bnext\.?js\b/i, skill: "Next.js" },
    { pattern: /\bnode\.?js\b|\bnode\b/i, skill: "Node.js" },
    { pattern: /\bexpress\b/i, skill: "Express.js" },
    { pattern: /\bvue\b/i, skill: "Vue.js" },
    { pattern: /\bangular\b/i, skill: "Angular" },
    { pattern: /\bc#\b|\bdotnet\b|\.net/i, skill: ".NET / C#" },
    { pattern: /\bphp\b/i, skill: "PHP" },
    { pattern: /\blaravel\b/i, skill: "Laravel" },
    { pattern: /\bgolang\b|\bgo developer\b/i, skill: "Go" },
    { pattern: /\brust\b/i, skill: "Rust" },
    { pattern: /\bsql\b/i, skill: "SQL" },
    { pattern: /\bpostgres(?:ql)?\b/i, skill: "PostgreSQL" },
    { pattern: /\bmysql\b/i, skill: "MySQL" },
    { pattern: /\bmongodb\b/i, skill: "MongoDB" },
    { pattern: /\bredis\b/i, skill: "Redis" },
    { pattern: /\bdocker\b/i, skill: "Docker" },
    { pattern: /\bkubernetes\b|\bk8s\b/i, skill: "Kubernetes" },
    { pattern: /\bgit\b/i, skill: "Git" },
    { pattern: /\bci\/cd\b|\bcontinuous integration\b|\bcontinuous delivery\b/i, skill: "CI/CD" },
    { pattern: /\baws\b/i, skill: "AWS" },
    { pattern: /\bazure\b/i, skill: "Azure" },
    { pattern: /\bgcp\b|\bgoogle cloud\b/i, skill: "GCP" },
    { pattern: /\bmachine learning\b|\bml\b/i, skill: "Machine Learning" },
    { pattern: /\bdeep learning\b/i, skill: "Deep Learning" },
    { pattern: /\bpytorch\b/i, skill: "PyTorch" },
    { pattern: /\btensorflow\b/i, skill: "TensorFlow" },
    { pattern: /\bscikit[- ]?learn\b/i, skill: "Scikit-learn" },
    { pattern: /\bpandas\b/i, skill: "Pandas" },
    { pattern: /\bnumpy\b/i, skill: "NumPy" },
    { pattern: /\bnlp\b|\bnatural language processing\b/i, skill: "NLP" },
    { pattern: /\bcomputer vision\b/i, skill: "Computer Vision" },
    { pattern: /\bllm\b|\blarge language model/i, skill: "LLM" },
    { pattern: /\bprompt engineering\b/i, skill: "Prompt Engineering" },
    { pattern: /\brag\b|\bretrieval[- ]augmented generation\b/i, skill: "RAG" },
    { pattern: /\bmlops\b/i, skill: "MLOps" },
    { pattern: /\blangchain\b/i, skill: "LangChain" },
    { pattern: /\bhugging ?face\b/i, skill: "Hugging Face" },
    { pattern: /\bpower bi\b|\btableau\b/i, skill: "Data Visualization" },
  ];

  const found: string[] = [];
  for (const entry of skillsCatalog) {
    if (entry.pattern.test(prompt)) {
      found.push(entry.skill);
    }
  }

  return mergeUniqueStrings(found, [], 12);
}

function extractPromptSignals(input: JobPostGenerationInput): PromptSignals {
  const prompt = input.prompt || "";
  const lower = prompt.toLowerCase();

  const roleTitle = getDefaultTitleFromPrompt(prompt);

  const yearsMatch = prompt.match(/\b(\d+(?:\.\d+)?)\s*(?:\+?\s*)?(?:years?|yrs?)\s*(?:of\s*)?experience\b/i);
  const yearsExperience = yearsMatch ? Number(yearsMatch[1]) : null;

  let location = "";
  const locationMatch =
    prompt.match(/\b(?:lives in|located in|based in)\s+([a-zA-Z\s]+?)(?:,|\.|$)/i) ||
    prompt.match(/\bin\s+([a-zA-Z\s]+?)(?:,|\.|$)/i);
  if (locationMatch?.[1]) {
    location = normalizeLocationFormat(locationMatch[1].trim());
  }
  if (!location && typeof input.locationHint === "string" && input.locationHint.trim()) {
    location = normalizeLocationFormat(input.locationHint.trim());
  }

  let salaryMin: number | null = null;
  let salaryMax: number | null = null;

  const fromTo = prompt.match(
    /\b(?:salary\s*)?(?:from\s*)?([\d,.]+k?)\s*(?:to|-|–)\s*([\d,.]+k?)\b/i
  );
  if (fromTo?.[1] && fromTo?.[2]) {
    salaryMin = parseLooseNumber(fromTo[1]);
    salaryMax = parseLooseNumber(fromTo[2]);
  } else {
    const between = prompt.match(/\bbetween\s+([\d,.]+k?)\s+and\s+([\d,.]+k?)\b/i);
    if (between?.[1] && between?.[2]) {
      salaryMin = parseLooseNumber(between[1]);
      salaryMax = parseLooseNumber(between[2]);
    }
  }

  if (salaryMin === null && typeof input.salaryMinHint === "number" && Number.isFinite(input.salaryMinHint)) {
    salaryMin = input.salaryMinHint;
  }
  if (salaryMax === null && typeof input.salaryMaxHint === "number" && Number.isFinite(input.salaryMaxHint)) {
    salaryMax = input.salaryMaxHint;
  }

  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
    const temp = salaryMin;
    salaryMin = salaryMax;
    salaryMax = temp;
  }

  if (
    !location &&
    !yearsExperience &&
    salaryMin === null &&
    salaryMax === null &&
    lower.includes("remote")
  ) {
    location = "Remote";
  }

  return {
    roleTitle,
    yearsExperience: yearsExperience !== null && Number.isFinite(yearsExperience) ? yearsExperience : null,
    location: normalizeLocationFormat(location),
    salaryMin,
    salaryMax,
    skillHints: extractSkillHints(prompt),
  };
}

function getRoleCategory(text: string) {
  const normalized = text.toLowerCase();
  if (/(ai engineer|machine learning|ml engineer|artificial intelligence|data scientist|llm|nlp|computer vision)/i.test(normalized)) {
    return "ai";
  }
  return "generic";
}

function inferJobLevel(inputLevel: string | undefined, yearsExperience: number | null) {
  const trimmedInputLevel = (inputLevel || "").trim();
  if (yearsExperience === null || !Number.isFinite(yearsExperience)) {
    return trimmedInputLevel;
  }

  const inferredLevel =
    yearsExperience <= 1
      ? "Entry Level"
      : yearsExperience <= 3
        ? "Junior Level"
        : yearsExperience <= 5
          ? "Mid Level"
          : "Senior Level";

  if (!trimmedInputLevel) {
    return inferredLevel;
  }

  if (/^mid-?senior level$/i.test(trimmedInputLevel)) {
    return inferredLevel;
  }

  return trimmedInputLevel;
}

function parseModelJson(content: string): unknown {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new JobPostGenerationError("AI model returned an empty response", 502);
  }

  const attempts: string[] = [trimmed];

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) {
    attempts.push(fenced[1].trim());
  }

  const extractedObject = extractBalancedJsonObject(trimmed);
  if (extractedObject) {
    attempts.push(extractedObject);
  }

  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    attempts.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  const uniqueAttempts = Array.from(new Set(attempts.filter(Boolean)));
  for (const candidate of uniqueAttempts) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Try next strategy.
    }
  }

  throw new JobPostGenerationError("AI model response was not valid JSON", 502);
}

function extractBalancedJsonObject(text: string) {
  const length = text.length;
  for (let start = 0; start < length; start += 1) {
    if (text[start] !== "{") continue;

    let depth = 0;
    let inString = false;
    let escaping = false;

    for (let index = start; index < length; index += 1) {
      const char = text[index];

      if (inString) {
        if (escaping) {
          escaping = false;
          continue;
        }
        if (char === "\\") {
          escaping = true;
          continue;
        }
        if (char === "\"") {
          inString = false;
        }
        continue;
      }

      if (char === "\"") {
        inString = true;
        continue;
      }

      if (char === "{") {
        depth += 1;
        continue;
      }

      if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          return text.slice(start, index + 1);
        }
      }
    }
  }

  return null as string | null;
}

function extractGeminiText(body: unknown): string {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new JobPostGenerationError("Unexpected Gemini response format", 502);
  }

  const candidates = (body as { candidates?: unknown }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new JobPostGenerationError("Gemini returned no candidates", 502);
  }

  const firstCandidate = candidates[0];
  if (
    !firstCandidate ||
    typeof firstCandidate !== "object" ||
    Array.isArray(firstCandidate)
  ) {
    throw new JobPostGenerationError("Gemini candidate is invalid", 502);
  }

  const content = (firstCandidate as { content?: unknown }).content;
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    throw new JobPostGenerationError("Gemini content is missing", 502);
  }

  const parts = (content as { parts?: unknown }).parts;
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new JobPostGenerationError("Gemini content parts are missing", 502);
  }

  const text = parts
    .map((part) => {
      if (!part || typeof part !== "object" || Array.isArray(part)) {
        return "";
      }
      const value = (part as { text?: unknown }).text;
      return typeof value === "string" ? value : "";
    })
    .join("\n")
    .trim();

  if (!text) {
    throw new JobPostGenerationError("Gemini returned empty text", 502);
  }

  return text;
}

/** Extract OpenAI-compatible chat completion response (used by Qwen, DeepSeek, GLM, and OpenRouter) */
function extractOpenAIText(body: unknown, providerLabel: string): string {
  if (!body || typeof body !== "object") {
    throw new JobPostGenerationError(`Unexpected ${providerLabel} response format`, 502);
  }

  const data = body as Record<string, any>;
  if (!Array.isArray(data.choices) || data.choices.length === 0) {
    throw new JobPostGenerationError(`${providerLabel} returned no choices`, 502);
  }

  const firstChoice = data.choices[0];
  if (!firstChoice || typeof firstChoice !== "object") {
    throw new JobPostGenerationError(`${providerLabel} choice is invalid`, 502);
  }

  const message = firstChoice.message;
  if (!message || typeof message !== "object") {
    throw new JobPostGenerationError(`${providerLabel} message is missing`, 502);
  }

  let content = message.content;
  if (typeof content !== "string") {
    if (typeof content === "object" && content !== null) {
      content = JSON.stringify(content);
    } else {
      throw new JobPostGenerationError(`${providerLabel} content is not a string`, 502);
    }
  }

  const trimmed = content.trim();
  if (!trimmed) {
    throw new JobPostGenerationError(`${providerLabel} returned empty content`, 502);
  }

  return trimmed;
}

function normalizeYearsExperience(value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.min(parsed, 60);
}

function normalizePromptSignalsFromModel(
  modelSignals: unknown,
  input: JobPostGenerationInput,
  fallback: PromptSignals
): PromptSignals {
  const row =
    modelSignals && typeof modelSignals === "object" && !Array.isArray(modelSignals)
      ? (modelSignals as Record<string, unknown>)
      : {};

  const roleTitle =
    asTrimmedString(row.roleTitle) ||
    asTrimmedString(row.title) ||
    fallback.roleTitle ||
    getDefaultTitleFromPrompt(input.prompt);

  const yearsExperienceRaw = normalizeYearsExperience(row.yearsExperience);
  const yearsExperience =
    yearsExperienceRaw !== null ? yearsExperienceRaw : fallback.yearsExperience;

  let location =
    asTrimmedString(row.location) ||
    asTrimmedString(input.locationHint) ||
    fallback.location;
  location = normalizeLocationFormat(location);

  let salaryMin = normalizeNullableSalary(row.salaryMin);
  let salaryMax = normalizeNullableSalary(row.salaryMax);
  if (salaryMin === null && typeof input.salaryMinHint === "number" && Number.isFinite(input.salaryMinHint)) {
    salaryMin = input.salaryMinHint;
  }
  if (salaryMax === null && typeof input.salaryMaxHint === "number" && Number.isFinite(input.salaryMaxHint)) {
    salaryMax = input.salaryMaxHint;
  }
  if (salaryMin === null) salaryMin = fallback.salaryMin;
  if (salaryMax === null) salaryMax = fallback.salaryMax;

  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
    const tmp = salaryMin;
    salaryMin = salaryMax;
    salaryMax = tmp;
  }

  const skillHints = mergeUniqueStrings(
    normalizeStringList(row.skillHints ?? row.skills, 12),
    fallback.skillHints,
    12
  );

  return {
    roleTitle,
    yearsExperience,
    location,
    salaryMin,
    salaryMax,
    skillHints,
  };
}

async function extractPromptSignalsWithOpenAI(
  input: JobPostGenerationInput,
  provider: OpenAICompatibleJobPostProvider,
  apiKey: string,
  timeoutMs: number,
  fallback: PromptSignals
): Promise<PromptSignals> {
  const providerLabel = getProviderLabel(provider);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  const salaryMinHint =
    typeof input.salaryMinHint === "number" && Number.isFinite(input.salaryMinHint)
      ? input.salaryMinHint
      : "Not specified";
  const salaryMaxHint =
    typeof input.salaryMaxHint === "number" && Number.isFinite(input.salaryMaxHint)
      ? input.salaryMaxHint
      : "Not specified";

  const extractionSystemPrompt = [
    "You are an expert recruiter parser.",
    "Extract structured hiring constraints from the user text.",
    "Return ONLY JSON with these keys exactly:",
    "roleTitle, yearsExperience, location, salaryMin, salaryMax, skillHints.",
    "Rules:",
    "- roleTitle: concise role name only.",
    "- yearsExperience: number or null.",
    "- location: city/country or remote/hybrid/on-site or empty string.",
    "- salaryMin and salaryMax: numbers or null.",
    "- skillHints: array of concrete skills/technologies.",
    "- Do not invent data not present in prompt/hints.",
  ].join("\n");

  const extractionUserPrompt = [
    `Role prompt: ${input.prompt}`,
    `Job level hint: ${input.jobLevel?.trim() || "Not specified"}`,
    `Employment type hint: ${input.employmentType?.trim() || "Not specified"}`,
    `Industry hint: ${input.industry?.trim() || "Not specified"}`,
    `Location hint: ${input.locationHint?.trim() || "Not specified"}`,
    `Salary min hint: ${salaryMinHint}`,
    `Salary max hint: ${salaryMaxHint}`,
  ].join("\n");

  try {
    const { endpoint, model } = getOpenAICompatibleProviderConfig(provider);

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: "system", content: extractionSystemPrompt },
          { role: "user", content: extractionUserPrompt },
        ],
        temperature: 0,
        response_format: { type: "json_object" },
      }),
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") || "";
    const responseBody = contentType.includes("application/json")
      ? await response.json().catch(() => null)
      : await response.text().catch(() => null);

    if (!response.ok) {
      const upstreamStatus = response.status;
      const mappedStatus =
        upstreamStatus === 401 ||
          upstreamStatus === 402 ||
          upstreamStatus === 403 ||
          upstreamStatus === 429
          ? upstreamStatus
          : 502;
      throw new JobPostGenerationError(
        extractProviderErrorMessage(provider, upstreamStatus, responseBody),
        mappedStatus
      );
    }

    const content = extractOpenAIText(responseBody, providerLabel);
    const modelSignals = parseModelJson(content);
    return normalizePromptSignalsFromModel(modelSignals, input, fallback);
  } catch (error: unknown) {
    if (error instanceof JobPostGenerationError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      throw new JobPostGenerationError(
        `${providerLabel} signal extraction timed out after ${Math.round(timeoutMs / 1000)}s`,
        504
      );
    }

    if (error instanceof Error && error.message.toLowerCase().includes("fetch")) {
      throw new JobPostGenerationError(`${providerLabel} signal extraction network error`, 502);
    }

    throw new JobPostGenerationError(`${providerLabel} signal extraction failed`, 500);
  } finally {
    clearTimeout(timeout);
  }
}

function buildAlignedDescription(title: string, input: JobPostGenerationInput, signals: PromptSignals) {
  const resolvedLevel = inferJobLevel(input.jobLevel, signals.yearsExperience);
  const levelText = resolvedLevel ? `${resolvedLevel} ` : "";
  const typeText = input.employmentType?.trim() ? ` (${input.employmentType.trim()})` : "";
  const industryText = input.industry?.trim() ? ` in the ${input.industry.trim()} industry` : "";
  const parts: string[] = [
    `We are looking for a ${levelText}${title}${typeText} to join our team${industryText}.`,
  ];

  if (signals.yearsExperience !== null) {
    parts.push(`Required experience: ${signals.yearsExperience} year(s).`);
  }
  if (signals.location) {
    parts.push(`Location: ${signals.location}.`);
  }
  if (signals.salaryMin !== null && signals.salaryMax !== null) {
    parts.push(`Salary range: ${signals.salaryMin} to ${signals.salaryMax}.`);
  } else if (signals.salaryMin !== null) {
    parts.push(`Minimum salary: ${signals.salaryMin}.`);
  } else if (signals.salaryMax !== null) {
    parts.push(`Maximum salary: ${signals.salaryMax}.`);
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function ensureRequirementsAligned(requirements: string[], title: string, signals: PromptSignals) {
  const aligned = [...requirements];

  if (signals.yearsExperience !== null) {
    const yearsNeedle = String(signals.yearsExperience);
    const hasYearsRequirement = aligned.some(
      (item) => /\byears?\b/i.test(item) && item.includes(yearsNeedle)
    );
    if (!hasYearsRequirement) {
      aligned.unshift(`${signals.yearsExperience} year(s) of relevant experience for ${title}.`);
    }
  }

  if (signals.location) {
    const hasLocationRequirement = aligned.some((item) =>
      item.toLowerCase().includes(signals.location.toLowerCase())
    );
    if (!hasLocationRequirement && !/(remote|hybrid|on-site|onsite)/i.test(signals.location)) {
      aligned.push(`Ability to work from ${signals.location}.`);
    }
  }

  return aligned.slice(0, 10);
}

function normalizeDraft(
  modelDraft: unknown,
  input: JobPostGenerationInput,
  signals: PromptSignals
): GeneratedJobPostDraft {
  const row =
    modelDraft && typeof modelDraft === "object" && !Array.isArray(modelDraft)
      ? (modelDraft as Record<string, unknown>)
      : {};

  const generatedTitle = asTrimmedString(row.title);
  const noisyGeneratedTitle =
    !generatedTitle ||
    generatedTitle.length > 80 ||
    /(salary|lives in|experience)/i.test(generatedTitle) ||
    generatedTitle.split(",").length > 2;
  const title = noisyGeneratedTitle ? signals.roleTitle : generatedTitle;

  const generatedDescription = asTrimmedString(row.description);
  const hasHardSignals =
    signals.yearsExperience !== null ||
    Boolean(signals.location) ||
    signals.salaryMin !== null ||
    signals.salaryMax !== null;

  const description = hasHardSignals
    ? buildAlignedDescription(title, input, signals)
    : generatedDescription || `We are hiring a ${title} to join our team and deliver high-impact outcomes.`;

  const responsibilities = normalizeStringList(row.responsibilities, 10);
  const requirements = normalizeStringList(row.requirements, 10);
  const skills = normalizeStringList(row.skills, 15);
  const mergedSkills = mergeUniqueStrings(signals.skillHints, skills, 15);

  const roleCategory = getRoleCategory(`${title} ${input.prompt}`);
  const safeResponsibilities =
    responsibilities.length > 0
      ? responsibilities
      : roleCategory === "ai"
        ? [
          "Design, train, and evaluate AI/ML models for business use cases.",
          "Build robust data preprocessing and feature engineering workflows.",
          "Deploy and monitor AI services with clear performance metrics.",
          "Collaborate with product and engineering teams to integrate model outputs.",
          "Improve model quality through experimentation and iteration.",
        ]
        : [
          "Deliver core responsibilities and outcomes for this role.",
          "Collaborate effectively with cross-functional stakeholders.",
          "Maintain quality standards, documentation, and continuous improvement.",
        ];

  const baseRequirements =
    requirements.length > 0
      ? requirements
      : roleCategory === "ai"
        ? [
          signals.yearsExperience !== null
            ? `${signals.yearsExperience} year(s) of relevant AI/ML experience.`
            : "Relevant professional experience in AI/ML engineering.",
          "Strong Python skills and experience with ML frameworks (PyTorch or TensorFlow).",
          "Ability to work with data pipelines, model evaluation, and deployment workflows.",
          "Strong communication and collaboration skills.",
        ]
        : [
          signals.yearsExperience !== null
            ? `${signals.yearsExperience} year(s) of relevant experience for this role.`
            : "Relevant professional experience for this role.",
          "Strong communication and collaboration skills.",
          "Ability to manage priorities and execute with accountability.",
        ];
  const safeRequirements = ensureRequirementsAligned(baseRequirements, title, signals);

  const safeSkills =
    mergedSkills.length > 0
      ? mergedSkills
      : roleCategory === "ai"
        ? ["Python", "Machine Learning", "Data Analysis", "Model Evaluation", "MLOps", "Problem Solving"]
        : ["Communication", "Problem Solving", "Teamwork"];

  let salaryMin = normalizeNullableSalary(row.salaryMin);
  let salaryMax = normalizeNullableSalary(row.salaryMax);

  if (signals.salaryMin !== null) {
    salaryMin = signals.salaryMin;
  }
  if (signals.salaryMax !== null) {
    salaryMax = signals.salaryMax;
  }

  if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
    const temp = salaryMin;
    salaryMin = salaryMax;
    salaryMax = temp;
  }

  const resolvedLocation =
    signals.location || normalizeLocationFormat(asTrimmedString(row.location));

  return {
    title,
    description,
    responsibilities: safeResponsibilities,
    requirements: safeRequirements,
    skills: safeSkills,
    location: normalizeLocationFormat(resolvedLocation),
    salaryMin,
    salaryMax,
  };
}

function buildFallbackDraft(input: JobPostGenerationInput, signals: PromptSignals): GeneratedJobPostDraft {
  const title = signals.roleTitle || getDefaultTitleFromPrompt(input.prompt);
  const resolvedLevel = inferJobLevel(input.jobLevel, signals.yearsExperience);
  const levelText = resolvedLevel ? `${resolvedLevel} ` : "";
  const typeText = input.employmentType?.trim() ? ` (${input.employmentType.trim()})` : "";
  const industryText = input.industry?.trim() ? ` in the ${input.industry.trim()} industry` : "";
  const roleCategory = getRoleCategory(`${title} ${input.prompt}`);

  const experienceSentence =
    signals.yearsExperience !== null
      ? `We are seeking a candidate with around ${signals.yearsExperience} year(s) of relevant experience.`
      : "We are seeking a candidate with relevant practical experience.";

  const locationSentence = signals.location
    ? `Preferred location: ${signals.location}.`
    : "";

  const salarySentence =
    signals.salaryMin !== null && signals.salaryMax !== null
      ? `Expected salary range: ${signals.salaryMin} to ${signals.salaryMax}.`
      : "";

  return {
    title,
    description: `We are looking for a ${levelText}${title}${typeText} to join our team${industryText}. ${experienceSentence} ${locationSentence} ${salarySentence}`.replace(/\s+/g, " ").trim(),
    responsibilities:
      roleCategory === "ai"
        ? [
          "Design, train, and evaluate AI/ML models for targeted use cases.",
          "Build data preprocessing and feature engineering workflows.",
          "Deploy and monitor models in production with clear KPIs.",
          "Collaborate with product and engineering to integrate AI capabilities.",
          "Iterate on model performance and reliability based on feedback.",
        ]
        : [
          "Own and execute key responsibilities for this role from planning to delivery.",
          "Collaborate with cross-functional teams to align priorities and timelines.",
          "Maintain quality standards, documentation, and continuous improvement.",
          "Monitor outcomes, resolve blockers, and communicate progress clearly.",
          "Contribute to team knowledge sharing and process optimization.",
        ],
    requirements:
      roleCategory === "ai"
        ? [
          signals.yearsExperience !== null
            ? `${signals.yearsExperience} year(s) of hands-on AI/ML experience.`
            : "Relevant AI/ML engineering experience.",
          "Strong Python skills and experience with ML frameworks.",
          "Knowledge of model evaluation, experimentation, and deployment.",
          "Good communication and collaboration skills.",
          "Ability to work in a fast-paced delivery environment.",
        ]
        : [
          signals.yearsExperience !== null
            ? `${signals.yearsExperience} year(s) of relevant experience in a similar role.`
            : "Relevant experience in a similar role and domain.",
          "Strong communication, ownership, and collaboration skills.",
          "Ability to prioritize tasks and deliver in a fast-paced environment.",
          "Problem-solving mindset with attention to detail.",
          "Comfort working with modern tools and team workflows.",
        ],
    skills: mergeUniqueStrings(
      signals.skillHints,
      roleCategory === "ai"
        ? ["Python", "Machine Learning", "Data Analysis", "Model Evaluation", "Deep Learning", "MLOps"]
        : [
          "Communication",
          "Problem Solving",
          "Collaboration",
          "Time Management",
          "Documentation",
          "Quality Focus",
        ],
      12
    ),
    location: normalizeLocationFormat(signals.location),
    salaryMin: signals.salaryMin,
    salaryMax: signals.salaryMax,
  };
}

export function createFallbackJobPostDraft(input: JobPostGenerationInput): GeneratedJobPostDraft {
  return buildFallbackDraft(input, extractPromptSignals(input));
}

function buildGenerationPrompt(input: JobPostGenerationInput, signals: PromptSignals) {
  const resolvedLevel = inferJobLevel(input.jobLevel, signals.yearsExperience);
  const salaryMinHint =
    typeof input.salaryMinHint === "number" && Number.isFinite(input.salaryMinHint)
      ? input.salaryMinHint
      : "Not specified";
  const salaryMaxHint =
    typeof input.salaryMaxHint === "number" && Number.isFinite(input.salaryMaxHint)
      ? input.salaryMaxHint
      : "Not specified";

  return [
    `Role prompt: ${input.prompt}`,
    `Job level: ${resolvedLevel || input.jobLevel?.trim() || "Not specified"}`,
    `Employment type: ${input.employmentType?.trim() || "Not specified"}`,
    `Industry: ${input.industry?.trim() || "Not specified"}`,
    `Location hint: ${input.locationHint?.trim() || "Not specified"}`,
    `Salary min hint: ${salaryMinHint}`,
    `Salary max hint: ${salaryMaxHint}`,
    `Parsed role title: ${signals.roleTitle || "Not specified"}`,
    `Parsed years experience: ${signals.yearsExperience ?? "Not specified"}`,
    `Parsed location: ${signals.location || "Not specified"}`,
    `Parsed salary min: ${signals.salaryMin ?? "Not specified"}`,
    `Parsed salary max: ${signals.salaryMax ?? "Not specified"}`,
    `Parsed skill hints: ${signals.skillHints.length > 0 ? signals.skillHints.join(", ") : "Not specified"}`,
    "Important: keep generated title concise (role name only), and map location/salary/experience/skills details from prompt.",
  ].join("\n");
}

export async function generateJobPostDraft(input: JobPostGenerationInput) {
  const fallbackPromptSignals = extractPromptSignals(input);
  const provider: JobPostProviderName =
    config.jobPostProvider === "gemini" ? "gemini" : config.jobPostProvider === "deepseek" ? "deepseek" : config.jobPostProvider === "glm" ? "glm" : config.jobPostProvider === "openrouter" ? "openrouter" : config.jobPostProvider === "groq" ? "groq" : "qwen";
  const providerLabel = getProviderLabel(provider);
  const apiKey =
    provider === "qwen" ? config.qwenApiKey.trim() : provider === "deepseek" ? config.deepseekApiKey.trim() : provider === "glm" ? config.glmApiKey.trim() : provider === "openrouter" ? config.openrouterApiKey.trim() : provider === "groq" ? config.groqApiKey.trim() : config.geminiApiKey.trim();
  let promptSignals = fallbackPromptSignals;

  if (!apiKey) {
    throw new JobPostGenerationError(
      provider === "qwen"
        ? "Qwen API key is missing. Please provide QWEN_API_KEY in server/.env (or DASHSCOPE_API_KEY)."
        : provider === "groq"
          ? "Groq API key is missing. Please provide GROQ_API_KEY in server/.env."
        : `${providerLabel} API key is missing. Please check your configuration.`,
      500
    );
  }

  if (Date.now() < providerQuotaCooldownUntilTs[provider]) {
    throw new JobPostGenerationError(
      `${providerLabel} quota cooldown is active due to recent rate limits. Please try again later.`,
      429
    );
  }

  if (provider !== "gemini") {
    try {
      const extractionTimeoutMs = Math.max(
        Math.min(config.jobPostGenerationTimeoutMs, provider === "qwen" || provider === "groq" ? 15000 : 8000),
        3000
      );
      promptSignals = await extractPromptSignalsWithOpenAI(
        input,
        provider,
        apiKey,
        extractionTimeoutMs,
        fallbackPromptSignals
      );
    } catch (error: unknown) {
      if (
        error instanceof JobPostGenerationError &&
        (error.statusCode === 401 ||
          error.statusCode === 402 ||
          error.statusCode === 403 ||
          error.statusCode === 429)
      ) {
        providerQuotaCooldownUntilTs[provider] = Date.now() + PROVIDER_QUOTA_COOLDOWN_MS;
        throw new JobPostGenerationError(
          `${providerLabel} is currently unavailable (status ${error.statusCode}). Please try again.`,
          error.statusCode
        );
      }
      const reason = error instanceof Error ? error.message : "unknown error";
      console.warn(
        "%s signal extraction failed (%s). Falling back to rule-based extraction.",
        providerLabel,
        reason
      );
      promptSignals = fallbackPromptSignals;
    }
  }

  const systemPrompt = [
    "You are an expert recruiter assistant.",
    "Generate a realistic, concise, professional job post draft.",
    "Return only a JSON object with exactly these keys:",
    'title, description, responsibilities, requirements, skills, location, salaryMin, salaryMax.',
    "rules:",
    "- CRITICAL: You MUST use the 'Role prompt' text directly to shape the tone, context, and specific details of the 'description' and 'responsibilities'.",
    "- Do not just generate a generic template. The 'description' must heavily reflect the specific wording and intent behind the 'Role prompt'.",
    "- responsibilities: array of short bullet points (5-8).",
    "- requirements: array of short bullet points (5-8).",
    "- skills: array of concrete skills (6-12).",
    "- salaryMin and salaryMax must be numbers or null.",
    "- treat parsed signals as source-of-truth for role, years, location, salary, and skills.",
    "- keep years experience, location, salary, and skills aligned with provided prompt and hints.",
    "- if user provides specific technologies (e.g., Python, React, AWS), include them in skills.",
    "- do not add seniority that conflicts with provided years of experience.",
    "- no markdown, no explanations, no extra keys.",
  ].join("\n");

  const runAttempt = async (timeoutMs: number) => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      if (provider !== "gemini") {
        const { endpoint, model } = getOpenAICompatibleProviderConfig(provider);
        const models = provider === "groq"
          ? Array.from(new Set([model, config.groqFallbackModel.trim(), ...config.groqFallbackModels].filter(Boolean)))
          : [model];
        let responseBody: unknown = null;
        let lastResponseStatus = 502;
        let lastResponseMessage = "";
        let completed = false;

        for (const currentModel of models) {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: currentModel,
              messages: [
                {
                  role: "system",
                  content: systemPrompt,
                },
                {
                  role: "user",
                  content: buildGenerationPrompt(input, promptSignals),
                },
              ],
              temperature: 0.4,
              response_format: { type: "json_object" },
              ...(provider === "groq" && currentModel.includes("qwen") ? { reasoning_effort: "none" } : {}),
            }),
            signal: controller.signal,
          });

          const contentType = response.headers.get("content-type") || "";
          responseBody = contentType.includes("application/json")
            ? await response.json().catch(() => null)
            : await response.text().catch(() => null);

          if (response.ok) {
            completed = true;
            break;
          }

          lastResponseStatus = response.status;
          lastResponseMessage = extractProviderErrorMessage(provider, response.status, responseBody);
          if (!(provider === "groq" && response.status === 403 && /blocked|enable this model|project/i.test(lastResponseMessage))) {
            break;
          }
        }

        if (!completed) {
          const mappedStatus =
            lastResponseStatus === 401 ||
              lastResponseStatus === 402 ||
              lastResponseStatus === 403 ||
              lastResponseStatus === 429
              ? lastResponseStatus
              : 502;

          throw new JobPostGenerationError(lastResponseMessage, mappedStatus);
        }

        const content = extractOpenAIText(responseBody, providerLabel);
        const modelDraft = parseModelJson(content);
        return normalizeDraft(modelDraft, input, promptSignals);
      }

      const modelName = encodeURIComponent(config.jobPostModel.trim());
      const endpoint = `${GEMINI_API_BASE_URL}/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`;

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents: [
            {
              role: "user",
              parts: [{ text: buildGenerationPrompt(input, promptSignals) }],
            },
          ],
          generationConfig: {
            temperature: 0.4,
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              required: [
                "title",
                "description",
                "responsibilities",
                "requirements",
                "skills",
                "location",
              ],
              properties: {
                title: { type: "STRING" },
                description: { type: "STRING" },
                responsibilities: {
                  type: "ARRAY",
                  items: { type: "STRING" },
                },
                requirements: {
                  type: "ARRAY",
                  items: { type: "STRING" },
                },
                skills: {
                  type: "ARRAY",
                  items: { type: "STRING" },
                },
                location: { type: "STRING" },
                salaryMin: { type: "NUMBER", nullable: true },
                salaryMax: { type: "NUMBER", nullable: true },
              },
            },
          },
        }),
        signal: controller.signal,
      });

      const contentType = response.headers.get("content-type") || "";
      const responseBody = contentType.includes("application/json")
        ? await response.json().catch(() => null)
        : await response.text().catch(() => null);

      if (!response.ok) {
        const upstreamStatus = response.status;
        const mappedStatus =
          upstreamStatus === 401 ||
            upstreamStatus === 402 ||
            upstreamStatus === 403 ||
            upstreamStatus === 429
            ? upstreamStatus
            : 502;

        throw new JobPostGenerationError(
          extractProviderErrorMessage(provider, upstreamStatus, responseBody),
          mappedStatus
        );
      }

      const content = extractGeminiText(responseBody);
      const modelDraft = parseModelJson(content);
      return normalizeDraft(modelDraft, input, promptSignals);
    } catch (error: unknown) {
      if (error instanceof JobPostGenerationError) {
        throw error;
      }

      if (error instanceof Error && error.name === "AbortError") {
        throw new JobPostGenerationError(
          `${providerLabel} request timed out after ${Math.round(timeoutMs / 1000)}s`,
          504
        );
      }

      if (error instanceof Error && error.message.toLowerCase().includes("fetch")) {
        throw new JobPostGenerationError(`${providerLabel} network error`, 502);
      }

      throw new JobPostGenerationError("Job post generation failed", 500);
    } finally {
      clearTimeout(timeout);
    }
  };

  const timeoutBase = Math.max(config.jobPostGenerationTimeoutMs, provider === "qwen" || provider === "groq" ? 15000 : 3000);
  const attemptTimeouts =
    provider === "qwen" || provider === "groq"
      ? [Math.min(timeoutBase, 30000), timeoutBase]
      : [timeoutBase, timeoutBase];

  let lastError: unknown = null;
  for (let attempt = 0; attempt < GENERATION_MAX_ATTEMPTS; attempt += 1) {
    const timeoutMs = attemptTimeouts[Math.min(attempt, attemptTimeouts.length - 1)];
    try {
      return await runAttempt(timeoutMs);
    } catch (error: unknown) {
      lastError = error;

      if (
        error instanceof JobPostGenerationError &&
        (error.statusCode === 402 || error.statusCode === 429)
      ) {
        providerQuotaCooldownUntilTs[provider] = Date.now() + PROVIDER_QUOTA_COOLDOWN_MS;
      }

      const isRetryableTimeout =
        error instanceof JobPostGenerationError &&
        error.statusCode === 504 &&
        attempt < GENERATION_MAX_ATTEMPTS - 1;

      if (isRetryableTimeout) {
        continue;
      }

      break;
    }
  }

  if (lastError instanceof JobPostGenerationError) {
    throw lastError;
  }

  if (lastError instanceof Error) {
    throw new JobPostGenerationError(
      `${providerLabel} failed (${lastError.message}). Please try again.`,
      500
    );
  }

  throw new JobPostGenerationError(
    `${providerLabel} generation failed due to an unknown error.`,
    500
  );
}
