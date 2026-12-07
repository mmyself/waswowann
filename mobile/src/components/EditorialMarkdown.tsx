import React from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { Colors, Fonts, Radius } from "@/src/theme/wasWoWann";
import {
  InlineSpan,
  MarkdownBlock,
  parseEditorialMarkdown,
} from "@/src/utils/markdownParser";

function renderSpans(spans: InlineSpan[], baseStyle: object) {
  return spans.map((span, idx) => {
    if (span.type === "bold") {
      return (
        <Text key={idx} style={[baseStyle, styles.bold]}>
          {span.text}
        </Text>
      );
    }
    if (span.type === "italic") {
      return (
        <Text key={idx} style={[baseStyle, styles.italic]}>
          {span.text}
        </Text>
      );
    }
    if (span.type === "code") {
      return (
        <Text key={idx} style={styles.inlineCode}>
          {` ${span.text} `}
        </Text>
      );
    }
    if (span.type === "link") {
      return (
        <Text
          key={idx}
          style={[baseStyle, styles.link]}
          onPress={() => void Linking.openURL(span.url)}
        >
          {span.label}
        </Text>
      );
    }
    return (
      <Text key={idx} style={baseStyle}>
        {span.text}
      </Text>
    );
  });
}

function renderBlock(block: MarkdownBlock, key: number) {
  switch (block.type) {
    case "heading": {
      const style =
        block.level === 1 ? styles.h1 : block.level === 2 ? styles.h2 : styles.h3;
      return (
        <Text key={key} style={style}>
          {renderSpans(block.spans, style)}
        </Text>
      );
    }
    case "paragraph":
      return (
        <Text key={key} style={styles.paragraph}>
          {renderSpans(block.spans, styles.paragraph)}
        </Text>
      );
    case "blockquote":
      return (
        <View key={key} style={styles.blockquote}>
          {block.lines.map((line, i) => (
            <Text key={i} style={styles.blockquoteText}>
              {renderSpans(line, styles.blockquoteText)}
            </Text>
          ))}
        </View>
      );
    case "list":
      return (
        <View key={key} style={styles.list}>
          {block.items.map((item, i) => (
            <View key={i} style={styles.listRow}>
              <Text style={styles.listMarker}>{item.marker}</Text>
              <Text style={styles.listText}>{renderSpans(item.spans, styles.listText)}</Text>
            </View>
          ))}
        </View>
      );
    case "code":
      return (
        <View key={key} style={styles.codeBlock}>
          <Text style={styles.codeText} selectable>
            {block.code}
          </Text>
        </View>
      );
    case "hr":
      return <View key={key} style={styles.hr} />;
    case "table":
      return (
        <ScrollView key={key} horizontal showsHorizontalScrollIndicator>
          <View style={styles.table}>
            <View style={styles.tableHeaderRow}>
              {block.headers.map((cell, ci) => (
                <Text key={ci} style={styles.tableHeaderCell}>
                  {renderSpans(cell, styles.tableHeaderCell)}
                </Text>
              ))}
            </View>
            {block.rows.map((row, ri) => (
              <View key={ri} style={styles.tableRow}>
                {row.map((cell, ci) => (
                  <Text key={ci} style={styles.tableCell}>
                    {renderSpans(cell, styles.tableCell)}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
  }
}

export function EditorialMarkdown({ content }: { content: string }) {
  const blocks = parseEditorialMarkdown(content);
  return <View style={styles.container}>{blocks.map((b, i) => renderBlock(b, i))}</View>;
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  h1: {
    fontFamily: Fonts.serif,
    fontSize: 19,
    lineHeight: 25,
    color: Colors.ink,
    marginTop: 4,
  },
  h2: {
    fontFamily: Fonts.serif,
    fontSize: 17,
    lineHeight: 23,
    color: Colors.ink,
    marginTop: 4,
  },
  h3: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: "700",
    color: Colors.ink,
    marginTop: 2,
  },
  paragraph: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.ink,
  },
  bold: {
    fontWeight: "700",
  },
  italic: {
    fontStyle: "italic",
  },
  link: {
    color: Colors.rust,
    textDecorationLine: "underline",
  },
  inlineCode: {
    fontFamily: Fonts.mono,
    fontSize: 13,
    backgroundColor: Colors.surfaceSubtle,
    color: Colors.ink,
  },
  blockquote: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.rust,
    backgroundColor: Colors.rustSoft,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    gap: 4,
  },
  blockquoteText: {
    fontFamily: Fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: Colors.ink,
  },
  list: {
    gap: 4,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  listMarker: {
    fontFamily: Fonts.mono,
    fontSize: 14,
    color: Colors.rust,
    minWidth: 16,
  },
  listText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 21,
    color: Colors.ink,
  },
  codeBlock: {
    backgroundColor: Colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    padding: 10,
  },
  codeText: {
    fontFamily: Fonts.mono,
    fontSize: 12,
    lineHeight: 18,
    color: Colors.ink,
  },
  hr: {
    height: 1,
    backgroundColor: Colors.line,
    marginVertical: 4,
  },
  table: {
    borderWidth: 1,
    borderColor: Colors.line,
    borderRadius: Radius.sm,
    overflow: "hidden",
  },
  tableHeaderRow: {
    flexDirection: "row",
    backgroundColor: Colors.surfaceSubtle,
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
  },
  tableHeaderCell: {
    width: 120,
    padding: 8,
    fontFamily: Fonts.sans,
    fontSize: 12,
    fontWeight: "700",
    color: Colors.ink,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: Colors.line,
  },
  tableCell: {
    width: 120,
    padding: 8,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: Colors.ink,
  },
});
