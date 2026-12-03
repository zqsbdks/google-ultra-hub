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

export async function listGeminiModels(apiKey: string): Promise<ModelListResult> {
  if (!apiKey.trim()) {
    return { ok: false, models: [], error: '请先输入 Gemini API Key。' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`,
      { signal: controller.signal }
    );
    if (!res.ok) {
      const errText = await res.text();
      return { ok: false, models: [], error: `HTTP ${res.status}: ${errText.slice(0, 180)}` };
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
      .filter((m) => /gemini-(3|4)|flash|carbon|neon|argon|hydrogen/i.test(m.id))
      .sort((a, b) => {
        const score = (id: string) => {
          if (id.includes('3.8-flash')) return 0;
          if (id.includes('4-hydrogen')) return 1;
          if (id.includes('3.5-flash') && !id.includes('lite')) return 2;
          if (id.includes('flash')) return 3;
          if (id.includes('4-argon')) return 4;
          if (id.includes('4-neon')) return 5;
          if (id.includes('4-carbon')) return 6;
          return 10;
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

interface GeminiBatchSummaryItem {
  id: string;
  titleZh: string;
  summaryZh: string;
  ultraRelevance: string;
  actionHint: string;
  tag: NewsTag;
  importance: NewsImportance;
}

export async function summarizeItemsWithGemini(
  items: RadarItem[],
  apiKey: string,
  modelId: string
): Promise<{ updatedItems: Map<string, GeminiBatchSummaryItem>; error?: string }> {
  const resultMap = new Map<string, GeminiBatchSummaryItem>();
  if (!apiKey.trim() || items.length === 0) {
    return { updatedItems: resultMap };
  }

  // Process up to 12 items in batches of 6
  const targets = items.slice(0, 12);
  const batches: RadarItem[][] = [];
  for (let i = 0; i < targets.length; i += 6) {
    batches.push(targets.slice(i, i + 6));
  }

  let lastError: string | undefined;

  for (const batch of batches) {
    const promptPayload = batch.map((item) => ({
      id: item.id,
      source: item.sourceName,
      title: item.title,
      snippet: item.rawSnippet
    }));

    const systemPrompt = `你是一个专为 Google AI Ultra 会员（拥有 Gemini 旗舰配额、Antigravity、Flow 积分、Colab 单元、AI Studio 月度 API 额度、YouTube Premium 家庭版、20TB/30TB 存储）服务的科技情报编辑。
请把以下 Google 官方博客文章批量提炼成 JSON 数组，每条必须保留原 id，并严格输出如下字段：
- id: 原样返回
- titleZh: 准确精炼的中文标题（不超过 28 字）
- summaryZh: 2~3 句中文核心解读，讲清楚发布了什么新能力/新产品
- ultraRelevance: 一句话说明这跟 Google AI Ultra 会员有没有直接关系（例如：配额提升、新增赠送权益、新工具上线或暂无直接福利关联）
- actionHint: 一句话行动建议（例如："去 AI Studio 试新模型"、"打开 Google Flow 体验"、"可忽略，纯行业资讯"）
- tag: 只能是 "new-model" | "ultra-perk" | "new-tool" | "general" 之一
- importance: 只能是 "high" | "medium" | "low" 之一（发布新模型、送新福利或重磅工具为 high）`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          modelId || 'gemini-3.8-flash'
        )}:generateContent?key=${encodeURIComponent(apiKey.trim())}`,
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
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json'
            }
          })
        }
      );

      if (!res.ok) {
        const errBody = await res.text();
        lastError = `Gemini API HTTP ${res.status}: ${errBody.slice(0, 180)}`;
        continue;
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      if (!rawText) continue;

      const parsed = JSON.parse(rawText) as GeminiBatchSummaryItem[];
      if (Array.isArray(parsed)) {
        for (const entry of parsed) {
          if (entry && entry.id) {
            resultMap.set(entry.id, entry);
          }
        }
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }

  return { updatedItems: resultMap, error: lastError };
}
