import type { DailyReviewSuggestionEntry, DailyReviewTodoItem, LLMServiceShape } from './types';

declare const todosManifest: DailyReviewTodoItem[];
declare const LLMService: LLMServiceShape;

type LLMAnswer = Awaited<ReturnType<LLMServiceShape['chat']>>;

/** The JSON of an answer, also if the AI wrote text around it. */
export function parseAnswer(answer: LLMAnswer): Record<string, unknown> | null | undefined {
  if (answer.parsed || !answer.reply) return answer.parsed;
  return LLMService.extractJsonPayloadFromText(answer.reply).parsed;
}

/** The name of the action that the AI chose. */
export function actionOf(parsed: Record<string, unknown> | null | undefined): string {
  return String(parsed?.action || parsed?.type || parsed?.command || '').toLowerCase().trim();
}

/** The summary as text: the AI may also send a list or an object. */
export function summaryToText(rawSummary: unknown, draftSummary: string): string {
  let reply = '';
  if (typeof rawSummary === 'string') {
    reply = rawSummary.trim();
  } else if (rawSummary && typeof rawSummary === 'object') {
    if (Array.isArray(rawSummary)) {
      reply = rawSummary.map(s => typeof s === 'string' ? s : JSON.stringify(s)).join('\n\n').trim();
    } else {
      const sumObj = rawSummary as Record<string, unknown>;
      reply = String(sumObj.summary || sumObj.final_summary || sumObj.text ||
        Object.values(sumObj).map(v => typeof v === 'string' ? v : JSON.stringify(v)).join('\n\n')
      ).trim();
    }
  } else {
    reply = String(rawSummary || draftSummary || '').trim();
  }
  return reply;
}

/** The suggestions as text with one per line: the AI may also send a list or an object. */
export function suggestionsToText(rawSuggestions: unknown): string {
  let cleanSuggestions = '';
  if (typeof rawSuggestions === 'string') {
    cleanSuggestions = rawSuggestions.trim();
  } else if (Array.isArray(rawSuggestions)) {
    cleanSuggestions = rawSuggestions.map(item => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const taskTitle = obj.title || obj.task || obj.description || '';
        const taskDur = obj.duration ? ` (Duration: ${obj.duration} min)` : '';
        const taskPrio = obj.priority ? ` (Priority: ${obj.priority})` : '';
        const taskDep = obj.dependsOn ? ` (Depends on: ${obj.dependsOn})` : '';
        return `- ${taskTitle}${taskDur}${taskPrio}${taskDep}`;
      }
      return String(item || '');
    }).filter(Boolean).join('\n').trim();
  } else if (rawSuggestions && typeof rawSuggestions === 'object') {
    cleanSuggestions = Object.values(rawSuggestions)
      .map(v => typeof v === 'string' ? v : (Array.isArray(v) ? v.join('\n') : JSON.stringify(v)))
      .join('\n').trim();
  } else if (rawSuggestions != null) {
    cleanSuggestions = String(rawSuggestions).trim();
  }
  return cleanSuggestions;
}

/** Reads the lines of the suggestions, such as "Call Ana (Duration: 15 min, Priority: High)". */
export function parseSuggestions(suggestionsText: string): DailyReviewSuggestionEntry[] {
  const suggestions: DailyReviewSuggestionEntry[] = [];
  const lines = suggestionsText.split('\n');
  lines.forEach(line => {
    const cleaned = line.replace(/^[\s*\-\+\d\.)\]]*/, '').trim();
    if (cleaned) {
      // Check for [UPDATE: <todo_id>] or [UPDATE: todo-xxx]
      let isUpdate = false;
      let targetTodoId: string | null = null;
      const updateMatch = cleaned.match(/\[UPDATE:\s*([^\]]+)\]/i);
      if (updateMatch) {
        isUpdate = true;
        targetTodoId = updateMatch[1].trim();
      }

      // Extract duration
      let duration = 30; // default
      const durationMatch = cleaned.match(/\((?:durée\s*estimée|durée|duration|time|estimé|est)\s*:\s*(\d+)\s*(?:min|minutes|m)?\)/i)
        || cleaned.match(/(\d+)\s*(?:min|minutes|m)\b/i);
      if (durationMatch) {
        duration = parseInt(durationMatch[1], 10);
      }
      
      // Extract priority
      let priority = "Medium";
      const priorityMatch = cleaned.match(/\b(High|Medium|Low|Haute|Moyenne|Basse)\b/i);
      if (priorityMatch) {
        const pStr = priorityMatch[1].toLowerCase();
        if (pStr === 'high' || pStr === 'haute') priority = 'High';
        else if (pStr === 'low' || pStr === 'basse') priority = 'Low';
      }

      // Extract dependencies: Depends on: <id> / Dépend de: <id> / Abhängig von: <id>
      let dependsOn: string | null = null;
      const depMatch = cleaned.match(/(?:depends\s*on|dépend\s*de|abhängig\s*von)\s*:\s*([a-zA-Z0-9_\-]+)/i);
      if (depMatch) {
        dependsOn = depMatch[1].trim();
      }

      // Extract reason if present
      let reason = '';
      const reasonMatch = cleaned.match(/(?:reason|raison|grund)\s*:\s*([^)]+)/i);
      if (reasonMatch) {
        reason = reasonMatch[1].trim();
      }
      
      // Strip metadata patterns to construct clean title
      const cleanTitle = cleaned
        .replace(/\[UPDATE:\s*[^\]]+\]/gi, '')
        .replace(/\((?:durée\s*estimée|durée|duration|time|estimé|est)\s*:\s*\d+\s*(?:min|minutes|m)?.*?\)/i, '')
        .replace(/\b\d+\s*(?:min|minutes|m)\b/gi, '')
        .replace(/\b(High|Medium|Low|Haute|Moyenne|Basse)\b/gi, '')
        .replace(/(?:depends\s*on|dépend\s*de|abhängig\s*von)\s*:\s*[a-zA-Z0-9_\-]+/gi, '')
        .replace(/(?:reason|raison|grund)\s*:\s*[^,)]+/gi, '')
        .replace(/,\s*priorité\s*:\s*/i, '')
        .replace(/,\s*priorité\s*/i, '')
        .replace(/\bPriorité\s*:\s*/gi, '')
        .replace(/\bPriority\s*:\s*/gi, '')
        .replace(/[()]/g, '')
        .replace(/^[\s,;\-:]+|[\s,;\-:]+$/g, '')
        .trim();

      // If not already marked as update, check if an existing open todo matches the title
      const manifestList = (typeof todosManifest !== 'undefined' && Array.isArray(todosManifest)) ? todosManifest : [];
      if (!isUpdate && cleanTitle) {
        const cleanLow = cleanTitle.toLowerCase();
        const matchedExisting = manifestList.find(todoItem => todoItem && todoItem.priority !== 'Done' && todoItem.title && todoItem.title.trim().toLowerCase() === cleanLow);
        if (matchedExisting) {
          isUpdate = true;
          targetTodoId = matchedExisting.id;
          priority = 'High';
        }
      }
        
      if (cleanTitle) {
        suggestions.push({
          title: cleanTitle,
          duration: duration,
          priority: priority,
          isUpdate: isUpdate,
          targetTodoId: targetTodoId,
          dependsOn: dependsOn,
          reason: reason
        });
      }
    }
  });
  return suggestions;
}
