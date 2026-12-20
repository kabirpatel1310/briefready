import type { ClientQuestion, ProjectBriefData } from '../types/brief';

function humanizeTopic(topic: string): string {
  return topic.replace(/_/g, ' ').trim();
}

export interface FormatBriefOptions {
  checkedItems?: Record<string, boolean>;
  customDeliverables?: string[];
}

export function formatBriefForCopy(
  brief: ProjectBriefData,
  questions: ClientQuestion[],
  options: FormatBriefOptions = {},
): string {
  const lines: string[] = [];
  const checkedItems = options.checkedItems ?? {};
  const customDeliverables = options.customDeliverables ?? [];

  const confirmedFields = brief.fields.filter((f) => f.status === 'confirmed');
  const openFields = brief.fields.filter((f) => f.status !== 'confirmed');

  lines.push(`# ${brief.title.trim() || 'Project Brief'}`);
  lines.push('');

  lines.push('## Confirmed Scope');
  if (confirmedFields.length === 0) {
    lines.push('To be confirmed');
  } else {
    for (const field of confirmedFields) {
      const quoteSuffix = field.quote ? ` ("${field.quote}")` : '';
      lines.push(`- **${field.name}**: ${field.value}${quoteSuffix}`);
    }
  }
  lines.push('');

  lines.push('## Explicit Exclusions');
  if (brief.exclusions.length > 0) {
    for (const excl of brief.exclusions) {
      const quoteSuffix = excl.quote ? ` ("${excl.quote}")` : '';
      lines.push(`- ${excl.text}${quoteSuffix}`);
    }
  } else {
    lines.push('None stated in original request.');
  }
  lines.push('');

  lines.push('## Open Decisions (To Be Confirmed)');
  if (openFields.length === 0 && brief.needs_clarification.length === 0) {
    lines.push('- None identified.');
  } else {
    for (const field of openFields) {
      const value = field.value.trim() || 'To be confirmed';
      const statusTag =
        field.status === 'unclear'
          ? 'Unclear'
          : field.status === 'excluded'
            ? 'Excluded'
            : 'Missing';
      lines.push(`- **${field.name}** (${statusTag}): ${value}`);
    }
    for (const item of brief.needs_clarification) {
      lines.push(`- **${humanizeTopic(item.topic)}** (Unclear): ${item.note}`);
    }
  }
  lines.push('');

  lines.push('## Deliverables Checklist');
  if (brief.checklist.length === 0 && customDeliverables.length === 0) {
    lines.push('- To be confirmed');
  } else {
    for (const item of brief.checklist) {
      const checked = checkedItems[item.item] ?? true;
      const box = checked ? '[x]' : '[ ]';
      lines.push(`- ${box} ${item.item} (Confirmed)`);
    }
    for (const item of customDeliverables) {
      const checked = checkedItems[item] ?? false;
      const box = checked ? '[x]' : '[ ]';
      lines.push(`- ${box} ${item} (To be confirmed)`);
    }
  }

  if (questions.length > 0) {
    lines.push('');
    lines.push('## Prioritized Client Questions');
    for (const q of questions) {
      lines.push(`- [${q.priority}] ${q.text}`);
      if (q.why.trim()) {
        lines.push(`  Why: ${q.why.trim()}`);
      }
    }
  }

  return lines.join('\n');
}

export function formatQuestionsForCopy(questions: ClientQuestion[]): string {
  if (questions.length === 0) return 'No open client questions.';
  const lines: string[] = ['Client Clarification Questions:', ''];
  questions.forEach((q, index) => {
    lines.push(`${index + 1}. [${q.priority} · ${humanizeTopic(q.topic)}] ${q.text}`);
    if (q.why.trim()) {
      lines.push(`   Why: ${q.why.trim()}`);
    }
  });
  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
