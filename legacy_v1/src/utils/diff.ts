import { ChangeItem } from '../types';

export interface DiffLine {
  left?: {
    lineNum: number;
    text: string;
    type: 'unchanged' | 'deleted' | 'modified';
  };
  right?: {
    lineNum: number;
    text: string;
    type: 'unchanged' | 'added' | 'modified';
  };
}

/**
 * Super lightweight, bulletproof Longest Common Subsequence (LCS) line-diffing algorithm.
 */
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const oldLines = oldText.split('\n').map(l => l.trimEnd());
  const newLines = newText.split('\n').map(l => l.trimEnd());

  const m = oldLines.length;
  const n = newLines.length;

  // Standard DP table for LCS
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldLines[i - 1] === newLines[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const diff: DiffLine[] = [];
  let i = m;
  let j = n;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldLines[i - 1] === newLines[j - 1]) {
      diff.unshift({
        left: { lineNum: i, text: oldLines[i - 1], type: 'unchanged' },
        right: { lineNum: j, text: newLines[j - 1], type: 'unchanged' },
      });
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      diff.unshift({
        right: { lineNum: j, text: newLines[j - 1], type: 'added' },
      });
      j--;
    } else {
      diff.unshift({
        left: { lineNum: i, text: oldLines[i - 1], type: 'deleted' },
      });
      i--;
    }
  }

  // Refine the diff: combine adjacent deleted + added lines into 'modified'
  const refinedDiff: DiffLine[] = [];
  for (let k = 0; k < diff.length; k++) {
    const current = diff[k];
    const next = diff[k + 1];

    if (current.left && !current.right && next && !next.left && next.right) {
      // Check if they are similar enough to be a modification (e.g. same general purpose)
      // We will merge them into a 'modified' side-by-side row
      refinedDiff.push({
        left: { lineNum: current.left.lineNum, text: current.left.text, type: 'modified' },
        right: { lineNum: next.right.lineNum, text: next.right.text, type: 'modified' },
      });
      k++; // Skip next element since we consumed it
    } else {
      refinedDiff.push(current);
    }
  }

  return refinedDiff;
}

/**
 * Calculates the percentage change between two texts.
 */
export function calculatePercentChange(oldText: string, newText: string): number {
  if (!oldText && !newText) return 0;
  if (!oldText || !newText) return 100;

  const oldLines = oldText.split('\n').filter(Boolean);
  const newLines = newText.split('\n').filter(Boolean);

  const diffResult = computeLineDiff(oldText, newText);
  let changesCount = 0;

  diffResult.forEach(row => {
    if (row.left?.type === 'deleted' || row.right?.type === 'added') {
      changesCount++;
    } else if (row.left?.type === 'modified' || row.right?.type === 'modified') {
      changesCount += 0.5; // Count modified lines as partial mutations
    }
  });

  const totalPossible = Math.max(oldLines.length, newLines.length, 1);
  const percent = Math.min(Math.round((changesCount / totalPossible) * 100), 100);

  return percent;
}

/**
 * Parses and extracts changes list in structured change table format.
 */
export function extractStructuredChanges(oldText: string, newText: string): ChangeItem[] {
  const changes: ChangeItem[] = [];
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');

  // Simple parser that matches headers like "Address:" or sections
  const parseSections = (lines: string[]) => {
    const sections: { [key: string]: string } = {};
    let currentHeader = 'General Document Info';
    let currentContent: string[] = [];

    lines.forEach(line => {
      const match = line.match(/^##\s*(.*?)$|^([A-Za-z0-9\s]+):\s*(.*)$/);
      if (match) {
        // Save previous section
        if (currentContent.length > 0) {
          sections[currentHeader] = currentContent.join('\n').trim();
        }
        currentHeader = match[1] || match[2];
        currentContent = match[3] ? [match[3]] : [];
      } else {
        currentContent.push(line);
      }
    });

    if (currentContent.length > 0) {
      sections[currentHeader] = currentContent.join('\n').trim();
    }

    return sections;
  };

  const oldSecs = parseSections(oldLines);
  const newSecs = parseSections(newLines);

  const allKeys = Array.from(new Set([...Object.keys(oldSecs), ...Object.keys(newSecs)]));

  allKeys.forEach((section, index) => {
    const oldVal = oldSecs[section] || '';
    const newVal = newSecs[section] || '';

    if (oldVal !== newVal) {
      let type: 'Added' | 'Removed' | 'Modified' = 'Modified';
      if (!oldVal) type = 'Added';
      else if (!newVal) type = 'Removed';

      changes.push({
        id: `change-${index}-${section.replace(/\s+/g, '-').toLowerCase()}`,
        section,
        oldValue: oldVal || '(Section Empty)',
        newValue: newVal || '(Section Removed)',
        type,
      });
    }
  });

  return changes;
}

/**
 * Returns a comma separated list of changed section names
 */
export function getChangedSectionsSummary(oldText: string, newText: string): string {
  const changes = extractStructuredChanges(oldText, newText);
  if (changes.length === 0) return 'None';
  return changes.map(c => c.section).slice(0, 3).join(', ') + (changes.length > 3 ? '...' : '');
}

export interface WordDiffToken {
  text: string;
  type: 'unchanged' | 'added' | 'deleted';
}

/**
 * Computes word-by-word or whitespace-split differences between two strings.
 */
export function computeWordDiff(oldStr: string, newStr: string): { left: WordDiffToken[]; right: WordDiffToken[] } {
  const oldWords = oldStr.split(/(\s+)/).filter(w => w !== '');
  const newWords = newStr.split(/(\s+)/).filter(w => w !== '');

  const m = oldWords.length;
  const n = newWords.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (oldWords[i - 1] === newWords[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  const left: WordDiffToken[] = [];
  const right: WordDiffToken[] = [];

  let i = m;
  let j = n;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && oldWords[i - 1] === newWords[j - 1]) {
      const token: WordDiffToken = { text: oldWords[i - 1], type: 'unchanged' };
      left.unshift(token);
      right.unshift(token);
      i--;
      j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      right.unshift({ text: newWords[j - 1], type: 'added' });
      j--;
    } else {
      left.unshift({ text: oldWords[i - 1], type: 'deleted' });
      i--;
    }
  }

  return { left, right };
}
