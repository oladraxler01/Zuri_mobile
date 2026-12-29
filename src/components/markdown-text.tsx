import React, { useMemo } from 'react';
import { Linking, ScrollView, Text, View, StyleSheet, type TextStyle } from 'react-native';
import { useTheme } from '@/theme';
import { latexToText } from '@/utils/latex-to-text';

/**
 * Markdown for Zuri's answers: headings (#), bullets (- * •), numbered lists,
 * > quotes, ``` code blocks, tables (shown as aligned rows), --- rules,
 * **bold**, *italic* / _italic_, `code` and [links](https://…).
 * LaTeX maths is turned into plain text (CO₂, x², →).
 * `style` is the base text style (colour, size); headings use the `headline` type style.
 * Text is selectable, so students can copy part of an answer.
 */
export function MarkdownText({ text, style }: { text: string; style?: TextStyle }) {
  const { colors, space, radius, type } = useTheme();
  const styles = useMemo(
    () =>
      StyleSheet.create({
        heading: { ...type.headline, color: colors.text, marginTop: space[2] },
        row: { flexDirection: 'row', gap: space[2] },
        marker: { minWidth: space[4], color: colors['text-muted'] },
        bold: { fontFamily: type.headline.fontFamily },
        italic: { fontStyle: 'italic' },
        code: { fontFamily: type.subhead.fontFamily, backgroundColor: colors['surface-sunken'], color: colors.text },
        link: { color: colors['accent-text'], textDecorationLine: 'underline' },
        block: {
          backgroundColor: colors['surface-sunken'],
          borderRadius: radius.md,
          padding: space[3],
        },
        blockText: { ...type.footnote, fontFamily: type.subhead.fontFamily, color: colors.text },
        quote: { borderLeftWidth: 3, borderLeftColor: colors.border, paddingLeft: space[3] },
        rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: space[2] },
        tableRow: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, paddingVertical: space[1] },
        tableCell: { flex: 1, paddingRight: space[2] },
      }),
    [colors, space, radius, type]
  );

  const inline = (s: string, base?: TextStyle): React.ReactNode[] =>
    s
      .split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*[^*\s][^*]*\*|(?<![\w])_[^_\s][^_]*_(?![\w]))/g)
      .filter(Boolean)
      .map((p, k) => {
        const st = [style, base];
        if (p.startsWith('**') && p.endsWith('**') && p.length > 4) return <Text key={k} style={[...st, styles.bold]}>{p.slice(2, -2)}</Text>;
        if (p.startsWith('`') && p.endsWith('`') && p.length > 2) return <Text key={k} style={[...st, styles.code]}>{p.slice(1, -1)}</Text>;
        const link = p.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
        if (link) {
          return (
            <Text key={k} style={[...st, styles.link]} accessibilityRole="link" onPress={() => Linking.openURL(link[2]).catch(() => {})}>
              {link[1]}
            </Text>
          );
        }
        if (((p.startsWith('*') && p.endsWith('*')) || (p.startsWith('_') && p.endsWith('_'))) && p.length > 2) {
          return <Text key={k} style={[...st, styles.italic]}>{p.slice(1, -1)}</Text>;
        }
        return p;
      });

  // Group lines into blocks: code fences and tables span several lines.
  const lines = latexToText(text).replace(/\r/g, '').split('\n');
  const out: React.ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    const key = `b${i}`;

    if (/^\s*```/.test(line)) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i++]);
      out.push(
        <ScrollView key={key} horizontal showsHorizontalScrollIndicator={false} style={styles.block}>
          <Text selectable style={styles.blockText}>{body.join('\n')}</Text>
        </ScrollView>
      );
      continue;
    }

    if (/^\s*\|.*\|\s*$/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        const cells = lines[i].trim().slice(1, -1).split('|').map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      i--;
      out.push(
        <View key={key}>
          {rows.map((cells, r) => (
            <View key={r} style={styles.tableRow}>
              {cells.map((c, ci) => (
                <Text key={ci} selectable style={[style, styles.tableCell, r === 0 && styles.bold]}>
                  {inline(c)}
                </Text>
              ))}
            </View>
          ))}
        </View>
      );
      continue;
    }

    if (!line.trim()) {
      out.push(<View key={key} style={{ height: space[1] }} />);
      continue;
    }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
      out.push(<View key={key} style={styles.rule} />);
      continue;
    }
    const heading = line.match(/^#{1,6}\s+(.*)$/);
    if (heading) {
      out.push(
        <Text key={key} selectable style={styles.heading} accessibilityRole="header">
          {inline(heading[1])}
        </Text>
      );
      continue;
    }
    const quote = line.match(/^\s*>\s?(.*)$/);
    if (quote) {
      out.push(
        <View key={key} style={styles.quote}>
          <Text selectable style={[style, { color: colors['text-muted'] }]}>{inline(quote[1])}</Text>
        </View>
      );
      continue;
    }
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const nested = (line.match(/^\s*/)?.[0].length ?? 0) >= 2;
      out.push(
        <View key={key} style={[styles.row, nested && { paddingLeft: space[4] }]}>
          <Text style={[style, styles.marker]}>{bullet ? '•' : `${numbered![1]}.`}</Text>
          <Text selectable style={[style, { flex: 1 }]}>{inline(bullet ? bullet[1] : numbered![2])}</Text>
        </View>
      );
      continue;
    }
    out.push(
      <Text key={key} selectable style={style}>
        {inline(line)}
      </Text>
    );
  }
  return <View style={{ gap: space[1] }}>{out}</View>;
}
