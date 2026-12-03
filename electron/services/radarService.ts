import { XMLParser } from 'fast-xml-parser';
import crypto from 'node:crypto';
import type {
  ModelListResult,
  NewsImportance,
  NewsTag,
  RadarItem,
  RssFeedSource
} from '../../src/shared/types';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true
});

function toArray<T>(val: T | T[] | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function stripHtml(raw: unknown): string {
  if (typeof raw === 'object' && raw !== null && '#text' in raw) {
    raw = (raw as { '#text': unknown })['#text'];
  }
  const text = String(raw ?? '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  return text.slice(0, 400);
}

function extractText(val: unknown): string {
  if (val == null) return '';
  if (typeof val === 'string' || typeof val === 'number') {
    return String(val).trim();
  }
  if (typeof val === 'object' && '#text' in val) {
    return String((val as { '#text': unknown })['#text'] ?? '').trim();
  }
  return '';
}

function extractAtomLink(linkField: unknown): string {
  const links = toArray(linkField as Record<string, unknown> | Record<string, unknown>[]);
  const alt = links.find((l) => l && l['@_rel'] === 'alternate' && l['@_href']);
  if (alt) return String(alt['@_href']);
  const firstHref = links.find((l) => l && l['@_href']);
  if (firstHref) return String(firstHref['@_href']);
  return extractText(linkField);
}

function makeItemId(link: string, title: string): string {
  const clean = (link || title).trim().toLowerCase();
  return crypto.createHash('sha1').update(clean).digest('hex').slice(0, 16);
}

export function parseFeedXml(xmlText: string, source: RssFeedSource): RadarItem[] {
  const doc = xmlParser.parse(xmlText) as Record<string, unknown>;
  const items: RadarItem[] = [];

  // RSS 2.0
  const rssChannel = (doc.rss as { channel?: { item?: unknown } } | undefined)?.channel;
  if (rssChannel?.item) {
    for (const rawItem of toArray(rssChannel.item as Record<string, unknown>[])) {
      const title = stripHtml(rawItem.title);
      const link = extractText(rawItem.link) || extractText(rawItem.guid);
      const publishedRaw = extractText(rawItem.pubDate) || extractText(rawItem['dc:date']);
      const publishedAt = publishedRaw ? new Date(publishedRaw).toISOString() : new Date().toISOString();
      const rawSnippet = stripHtml(rawItem.description || rawItem['content:encoded']);
      if (!title || !link) continue;

      const classified = classifyLocally(title, rawSnippet, source);
      items.push({
        id: makeItemId(link, title),
        title,
        link,
        publishedAt: Number.isNaN(Date.parse(publishedAt)) ? new Date().toISOString() : publishedAt,
        sourceId: source.id,
        sourceName: source.name,
        rawSnippet,
        tag: classified.tag,
        importance: classified.importance,
        aiProcessed: false,
        isRead: false
      });
    }
    return items;
  }

  // Atom (Google Developers Blog, Workspace Updates)
  const atomFeed = doc.feed as { entry?: unknown } | undefined;
  if (atomFeed?.entry) {
    for (const rawEntry of toArray(atomFeed.entry as Record<string, unknown>[])) {
      const title = stripHtml(rawEntry.title);
      const link = extractAtomLink(rawEntry.link) || extractText(rawEntry.id);
      const publishedRaw = extractText(rawEntry.published) || extractText(rawEntry.updated);
      const publishedAt = publishedRaw ? new Date(publishedRaw).toISOString() : new Date().toISOString();
      const rawSnippet = stripHtml(rawEntry.summary || rawEntry.content);
      if (!title || !link) continue;

      const classified = classifyLocally(title, rawSnippet, source);
      items.push({
        id: makeItemId(link, title),
        title,
        link,
        publishedAt: Number.isNaN(Date.parse(publishedAt)) ? new Date().toISOString() : publishedAt,
        sourceId: source.id,
        sourceName: source.name,
        rawSnippet,
        tag: classified.tag,
        importance: classified.importance,
        aiProcessed: false,
        isRead: false
      });
    }
  }

  return items;
}

export function classifyLocally(
  title: string,
  snippet: string,
  source: RssFeedSource
): { tag: NewsTag; importance: NewsImportance } {
  const haystack = `${title} ${snippet}`.toLowerCase();

  if (
    /\b(ultra|google one|youtube premium|credits?|benefit|storage|family plan|colab|ai studio)\b/.test(
      haystack
    ) ||
    source.id === 'blog-google-one'
  ) {
    return { tag: 'ultra-perk', importance: 'high' };
  }

  if (
    /\b(gemini 4|gemini 3|veo|imagen|genie|carbon|neon|argon|hydrogen|flash|deep think|model|benchmark)\b/.test(
      haystack
    )
  ) {
    return { tag: 'new-model', importance: 'high' };
  }

  if (
    /\b(antigravity|jules|flow|whisk|notebooklm|gemini notebook|auto browse|project |labs|launch|introducing|announcing)\b/.test(
      haystack
    )
  ) {
    return { tag: 'new-tool', importance: 'high' };
  }

  return { tag: 'general', importance: 'medium' };
}

export async function fetchAllFeeds(
  feeds: RssFeedSource[]
): Promise<{ items: RadarItem[]; errors: string[] }> {
  const enabled = feeds.filter((f) => f.enabled);
  const errors: string[] = [];
  const collected: RadarItem[] = [];

  await Promise.all(
    enabled.map(async (source) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const res = await fetch(source.url, {
          signal: controller.signal,
          headers: {
            'User-Agent': 'GoogleUltraHub/1.0 (+https://github.com)'
          }
        });
        if (!res.ok) {
          errors.push(`${source.name}: HTTP ${res.status}`);
          return;
        }
        const xmlText = await res.text();
        const parsed = parseFeedXml(xmlText, source);
        collected.push(...parsed);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`${source.name}: ${msg}`);
      } finally {
        clearTimeout(timer);
      }
    })
  );

  // Deduplicate by item id and sort newest first
  const map = new Map<string, RadarItem>();
  for (const item of collected) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }

  const sorted = [...map.values()].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
  );
  return { items: sorted.slice(0, 80), errors };
}

async function geminiFetch(
  url: string,
  apiKey: string,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('x-goog-api-key', apiKey.trim());
  return fetch(url, { ...init, headers });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 500 || status === 502 || status === 503 || status === 504;
}

export function buildFallbackModelQueue(
  primaryModel: string,
  availableModelIds: string[]
): string[] {
  const cleanPrimary = primaryModel.trim();
  const seen = new Set<string>();
  const queue: string[] = [];

  if (cleanPrimary) {
    seen.add(cleanPrimary);
    queue.push(cleanPrimary);
  }

  const remaining = availableModelIds.filter((id) => id && !seen.has(id));
  const pickPool = (matcher: (id: string) => boolean): string[] =>
    remaining.filter((id) => matcher(id.toLowerCase()));

  // Diverse capacity pools so if one pool (e.g. Flash) has a 503 spike, we try Lite, Pro/Argon, and Gemma too
  const poolLite = pickPool((s) => s.includes('flash-lite'));
  const poolStableFlash = pickPool(
    (s) =>
      !s.includes('flash-lite') &&
      (s.includes('3.5-flash') ||
        s.includes('3-flash') ||
        s.includes('2.5-flash') ||
        s.includes('4-hydrogen') ||
        s.includes('3.8-flash') ||
        s.includes('flash'))
  );
  const poolPro = pickPool(
    (s) =>
      !s.includes('flash') &&
      (s.includes('4-argon') || s.includes('4-neon') || s.includes('pro') || s.includes('gemini'))
  );
  const poolGemma = pickPool((s) => s.includes('gemma'));

  const pools = [poolLite, poolStableFlash, poolPro, poolGemma];
  let round = 0;
  while (queue.length < 6) {
    let addedInRound = false;
    for (const pool of pools) {
      if (queue.length >= 6) break;
      while (round < pool.length) {
        const candidate = pool[round];
        if (!seen.has(candidate)) {
          seen.add(candidate);
          queue.push(candidate);
          addedInRound = true;
          break;
        }
        round++;
      }
    }
    if (!addedInRound) break;
    round++;
  }

  return queue.slice(0, 6);
}

export async function listGeminiModels(apiKey: string): Promise<ModelListResult> {
  if (!apiKey.trim()) {
    return { ok: false, models: [], error: '请先输入 Gemini API Key。' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await geminiFetch(
      'https://generativelanguage.googleapis.com/v1beta/models',
      apiKey,
      { signal: controller.signal }
    );
    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, models: [], error: `HTTP ${res.status}: ${errText.slice(0, 220)}` };
    }
    const json = (await res.json()) as {
      models?: Array<{
        name: string;
        displayName?: string;
        description?: string;
        supportedGenerationMethods?: string[];
      }>;
    };
    const filtered = (json.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => ({
        id: m.name.replace(/^models\//, ''),
        displayName: m.displayName || m.name.replace(/^models\//, ''),
        description: m.description
      }))
      .filter(
        (m) =>
          /(gemini|gemma)/i.test(m.id) &&
          !/embedding|aqa|imagen|tts|robotics|computer-use/i.test(m.id)
      )
      .sort((a, b) => {
        const score = (id: string) => {
          if (id.includes('flash-lite')) return 0;
          if (id.includes('3.8-flash')) return 1;
          if (id.includes('4-hydrogen')) return 2;
          if (id.includes('3.5-flash')) return 3;
          if (id.includes('3-flash')) return 4;
          if (id.includes('2.5-flash')) return 5;
          if (id.includes('flash')) return 6;
          if (id.includes('4-argon')) return 7;
          if (id.includes('4-neon')) return 8;
          if (id.includes('gemma')) return 11;
          return 12;
        };
        return score(a.id) - score(b.id);
      });

    return { ok: true, models: filtered };
  } catch (err) {
    return { ok: false, models: [], error: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

export interface GeminiBatchSummaryItem {
  id: string;
  titleZh: string;
  summaryZh: string;
  ultraRelevance: string;
  actionHint: string;
  tag: NewsTag;
  importance: NewsImportance;
}

const VALID_TAGS: NewsTag[] = ['new-model', 'ultra-perk', 'new-tool', 'general'];
const VALID_IMPORTANCE: NewsImportance[] = ['high', 'medium', 'low'];

function normalizeBatchItem(raw: Record<string, unknown>): GeminiBatchSummaryItem | null {
  const id = String(raw.id ?? '').trim();
  if (!id) return null;
  const rawTag = String(raw.tag ?? 'general') as NewsTag;
  const rawImp = String(raw.importance ?? 'medium') as NewsImportance;
  return {
    id,
    titleZh: String(raw.titleZh ?? '').trim(),
    summaryZh: String(raw.summaryZh ?? '').trim(),
    ultraRelevance: String(raw.ultraRelevance ?? '').trim(),
    actionHint: String(raw.actionHint ?? '').trim(),
    tag: VALID_TAGS.includes(rawTag) ? rawTag : 'general',
    importance: VALID_IMPORTANCE.includes(rawImp) ? rawImp : 'medium'
  };
}

export function extractBatchSummariesFromResponse(json: unknown): {
  items: GeminiBatchSummaryItem[];
  rawPreview: string;
  finishReason?: string;
} {
  const payload = json as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };
  const candidate = payload?.candidates?.[0];
  const finishReason = candidate?.finishReason;
  const parts = candidate?.content?.parts ?? [];

  const nonThoughtTexts = parts
    .filter((p) => !p.thought && typeof p.text === 'string' && p.text.trim())
    .map((p) => p.text!.trim());

  const fallbackTexts = parts
    .filter((p) => typeof p.text === 'string' && p.text.trim())
    .map((p) => p.text!.trim());

  const joined = (nonThoughtTexts.length > 0 ? nonThoughtTexts : fallbackTexts).join('\n').trim();
  if (!joined) {
    return { items: [], rawPreview: '', finishReason };
  }

  // Strip optional markdown code fences
  let cleaned = joined
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const tryParse = (txt: string): unknown => {
    try {
      return JSON.parse(txt);
    } catch {
      return undefined;
    }
  };

  let parsed = tryParse(cleaned);
  if (parsed === undefined) {
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    const firstArr = cleaned.indexOf('[');
    const lastArr = cleaned.lastIndexOf(']');

    if (firstArr !== -1 && lastArr > firstArr && (firstObj === -1 || firstArr < firstObj)) {
      parsed = tryParse(cleaned.slice(firstArr, lastArr + 1));
    } else if (firstObj !== -1 && lastObj > firstObj) {
      parsed = tryParse(cleaned.slice(firstObj, lastObj + 1));
    }
  }

  let rawArray: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawArray = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) {
      rawArray = obj.items;
    } else if (Array.isArray(obj.articles)) {
      rawArray = obj.articles;
    } else if (Array.isArray(obj.results)) {
      rawArray = obj.results;
    } else {
      const firstArrVal = Object.values(obj).find((v) => Array.isArray(v));
      if (Array.isArray(firstArrVal)) {
        rawArray = firstArrVal;
      }
    }
  }

  const items: GeminiBatchSummaryItem[] = [];
  for (const entry of rawArray) {
    if (entry && typeof entry === 'object') {
      const normalized = normalizeBatchItem(entry as Record<string, unknown>);
      if (normalized) items.push(normalized);
    }
  }

  return { items, rawPreview: cleaned.slice(0, 180), finishReason };
}

const SUMMARY_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          id: { type: 'STRING' },
          titleZh: { type: 'STRING' },
          summaryZh: { type: 'STRING' },
          ultraRelevance: { type: 'STRING' },
          actionHint: { type: 'STRING' },
          tag: {
            type: 'STRING',
            enum: ['new-model', 'ultra-perk', 'new-tool', 'general']
          },
          importance: {
            type: 'STRING',
            enum: ['high', 'medium', 'low']
          }
        },
        required: [
          'id',
          'titleZh',
          'summaryZh',
          'ultraRelevance',
          'actionHint',
          'tag',
          'importance'
        ]
      }
    }
  },
  required: ['items']
};

export async function summarizeItemsWithGemini(
  items: RadarItem[],
  apiKey: string,
  modelId: string,
  onBatchDone?: (entries: GeminiBatchSummaryItem[]) => void
): Promise<{
  updatedItems: Map<string, GeminiBatchSummaryItem>;
  error?: string;
  usedModel?: string;
  switchedFromModel?: string;
  triedModels: string[];
}> {
  const resultMap = new Map<string, GeminiBatchSummaryItem>();
  const primaryModel = (modelId || 'gemini-3.8-flash').trim();
  if (!apiKey.trim() || items.length === 0) {
    return { updatedItems: resultMap, triedModels: [] };
  }

  let activeModel = primaryModel;
  const targets = items.slice(0, 6);
  const batches: RadarItem[][] = [];
  for (let i = 0; i < targets.length; i += 3) {
    batches.push(targets.slice(i, i + 3));
  }

  let cachedAvailableModels: string[] | null = null;
  const congestedModels = new Set<string>();
  const triedModels = new Set<string>();
  let lastError: string | undefined;
  let lastHttpStatus = 0;
  let usedModel: string | undefined;

  const ensureAvailableModels = async (): Promise<string[]> => {
    if (cachedAvailableModels !== null) return cachedAvailableModels;
    const listRes = await listGeminiModels(apiKey);
    cachedAvailableModels = listRes.ok ? listRes.models.map((m) => m.id) : [];
    return cachedAvailableModels;
  };

  const callBatch = async (
    batch: RadarItem[],
    targetModel: string,
    useSchema: boolean
  ): Promise<Response> => {
    const promptPayload = batch.map((item) => ({
      id: item.id,
      source: item.sourceName,
      title: item.title,
      snippet: item.rawSnippet.slice(0, 260)
    }));

    const systemPrompt = `你是一个专为 Google AI Ultra 会员（拥有 Gemini 旗舰配额、Antigravity、Flow 积分、Colab 单元、AI Studio 月度 API 额度、YouTube Premium 家庭版、20TB/30TB 存储）服务的科技情报编辑。
请把以下 Google 官方博客文章批量提炼成 JSON 对象 {"items": [...]}，每条必须保留原 id，并严格输出如下字段：
- id: 原样返回
- titleZh: 准确精炼的中文标题（不超过 28 字）
- summaryZh: 2~3 句中文核心解读，讲清楚发布了什么新能力/新产品
- ultraRelevance: 一句话说明这跟 Google AI Ultra 会员有没有直接关系（例如：配额提升、新增赠送权益、新工具上线或暂无直接福利关联）
- actionHint: 一句话行动建议（例如："去 AI Studio 试新模型"、"打开 Google Flow 体验"、"可忽略，纯行业资讯"）
- tag: 只能是 "new-model" | "ultra-perk" | "new-tool" | "general" 之一
- importance: 只能是 "high" | "medium" | "low" 之一（发布新模型、送新福利或重磅工具为 high）`;

    const generationConfig: Record<string, unknown> = {
      temperature: 0.2,
      maxOutputTokens: 4096,
      responseMimeType: 'application/json'
    };
    if (useSchema) {
      generationConfig.responseSchema = SUMMARY_RESPONSE_SCHEMA;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    try {
      return await geminiFetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          targetModel
        )}:generateContent`,
        apiKey,
        {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `${systemPrompt}\n\n文章列表：\n${JSON.stringify(promptPayload, null, 2)}`
                  }
                ]
              }
            ],
            generationConfig
          })
        }
      );
    } finally {
      clearTimeout(timer);
    }
  };

  const tryModelOnBatch = async (
    batch: RadarItem[],
    targetModel: string,
    allowBackoffRetries: boolean
  ): Promise<{ entries: GeminiBatchSummaryItem[]; error?: string; status: number }> => {
    triedModels.add(targetModel);
    const backoffDelays = allowBackoffRetries ? [2000, 4000] : [];

    for (let attempt = 0; attempt <= backoffDelays.length; attempt++) {
      let res = await callBatch(batch, targetModel, true);
      if (res.status === 400) {
        // Retry without strict responseSchema (e.g. gemma or older models rejecting schema enum)
        res = await callBatch(batch, targetModel, false);
      }

      if (res.ok) {
        const json = (await res.json()) as unknown;
        const { items: extracted, rawPreview, finishReason } =
          extractBatchSummariesFromResponse(json);
        if (extracted.length > 0) {
          return { entries: extracted, status: 200 };
        }
        return {
          entries: [],
          status: 200,
          error: `模型 (${targetModel}) 未返回可解析的 JSON（finishReason=${
            finishReason || 'unknown'
          }）：${rawPreview || '空响应'}`
        };
      }

      lastHttpStatus = res.status;
      const errBody = await res.text();
      const errText = `Gemini API (${targetModel}) HTTP ${res.status}: ${errBody.slice(0, 200)}`;

      if (isRetryableStatus(res.status) && attempt < backoffDelays.length) {
        await sleep(backoffDelays[attempt]);
        continue;
      }

      return { entries: [], status: res.status, error: errText };
    }

    return { entries: [], status: 503, error: '请求超时或重试耗尽' };
  };

  for (let bIdx = 0; bIdx < batches.length; bIdx++) {
    const batch = batches[bIdx];
    if (bIdx > 0) {
      await sleep(1500);
    }

    try {
      let succeeded = false;

      if (!congestedModels.has(activeModel)) {
        const primaryAttempt = await tryModelOnBatch(batch, activeModel, true);
        if (primaryAttempt.entries.length > 0) {
          for (const entry of primaryAttempt.entries) {
            resultMap.set(entry.id, entry);
          }
          usedModel = activeModel;
          onBatchDone?.(primaryAttempt.entries);
          succeeded = true;
        } else {
          lastError = primaryAttempt.error;
          if (primaryAttempt.status === 404 || isRetryableStatus(primaryAttempt.status)) {
            congestedModels.add(activeModel);
          }
        }
      }

      if (!succeeded) {
        const available = await ensureAvailableModels();
        const candidates = buildFallbackModelQueue(activeModel, available).filter(
          (m) => !congestedModels.has(m)
        );

        let fallbackTried = 0;
        for (const fallback of candidates) {
          if (fallbackTried >= 4) break;
          fallbackTried++;
          await sleep(1000);

          const fbAttempt = await tryModelOnBatch(batch, fallback, false);
          if (fbAttempt.entries.length > 0) {
            for (const entry of fbAttempt.entries) {
              resultMap.set(entry.id, entry);
            }
            activeModel = fallback;
            usedModel = fallback;
            onBatchDone?.(fbAttempt.entries);
            succeeded = true;
            break;
          } else {
            lastError = fbAttempt.error;
            if (fbAttempt.status === 404 || isRetryableStatus(fbAttempt.status)) {
              congestedModels.add(fallback);
            }
          }
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  let formattedError: string | undefined;
  if (resultMap.size === 0 || (batches.length > 1 && lastError && resultMap.size < targets.length)) {
    if (lastHttpStatus === 503 || (lastError && lastError.includes('503'))) {
      formattedError = `谷歌 API 当前高峰期拥堵（HTTP 503，已自动退避重试并尝试了 ${
        triedModels.size
      } 个模型：${[...triedModels].join(
        ' / '
      )}）。提示：若当前 API Key 所在项目尚未绑定 Ultra 赠送的每月免费结算额度（仍处于 Free Tier 免费池），高峰极易触发 503；建议在 Google AI Studio 绑定免费月度额度升级为付费通道，或几分钟后再试。`;
    } else {
      formattedError = lastError;
    }
  }

  const switchedFromModel =
    usedModel && usedModel !== primaryModel ? primaryModel : undefined;

  return {
    updatedItems: resultMap,
    error: formattedError,
    usedModel,
    switchedFromModel,
    triedModels: [...triedModels]
  };
}
