import { useEffect, useRef, type ComponentRef, type ReactElement, type ReactNode } from 'react';
import { AccessibilityInfo, Text, View, findNodeHandle } from 'react-native';

import { useTheme } from '@shared/ui';

import type { LocatedNode } from '../domain/routine-iterator';

import { DragHandle, NodeActions } from './node-controls';
import { useEditorRowContext } from './routine-editor-context';

/** Indentation of a row by its nesting level (S2-18). */
export function useIndent(depth: number): number {
  const { spacing } = useTheme();
  return (depth - 1) * spacing.medium;
}

export function Title({ children, label }: { readonly children: string; readonly label?: string }) {
  const { colors, typography } = useTheme();
  return (
    <Text
      accessibilityLabel={label}
      style={{
        flex: 1,
        color: colors.text,
        fontSize: typography.bodySize,
        fontWeight: typography.strongWeight,
      }}
    >
      {children}
    </Text>
  );
}

export function Caption({ children }: { readonly children: string }) {
  const { colors, typography } = useTheme();
  return (
    <Text style={{ color: colors.textMuted, fontSize: typography.captionSize }}>{children}</Text>
  );
}

interface FrameProps {
  readonly located: LocatedNode;
  readonly name: string;
  readonly header: ReactNode;
  readonly children?: ReactNode;
}

/**
 * Common frame of a node row: indentation by depth, drag handle, header, content, the node's
 * problems inline (domain messages) and the Move / Remove actions. The focused node (after a move
 * or a jump to a problem) is highlighted and gets screen-reader focus (S2-17, S2-19).
 */
export function NodeFrame({ located, name, header, children }: FrameProps): ReactElement {
  const { tree, issuesAt } = useEditorRowContext();
  const { colors, spacing, typography, shape } = useTheme();
  const indent = useIndent(located.depth);
  const focused = tree.focusedNodeId === located.node.id;
  const issues = issuesAt(located.path);
  const frame = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const handle = focused ? findNodeHandle(frame.current) : null;
    if (typeof handle === 'number') AccessibilityInfo.setAccessibilityFocus(handle);
  }, [focused]);
  return (
    <View
      ref={frame}
      testID={`node-row-${located.node.id}`}
      accessibilityState={{ selected: focused }}
      style={{
        marginLeft: indent,
        gap: spacing.small,
        padding: spacing.small,
        borderLeftWidth: shape.borderWidth,
        borderWidth: focused ? shape.borderWidth : 0,
        borderColor: focused ? colors.accent : colors.border,
        borderLeftColor:
          issues.length > 0 ? colors.danger : focused ? colors.accent : colors.border,
        borderRadius: shape.cornerRadius,
        backgroundColor: colors.background,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.small }}>
        <DragHandle located={located} name={name} />
        {header}
      </View>
      {children}
      {issues.map((issue, index) => (
        <Text
          // Several issues can share a code; their order is the domain's.
          key={`${issue.code}:${index}`}
          style={{ color: colors.danger, fontSize: typography.captionSize }}
        >
          {issue.message}
        </Text>
      ))}
      <NodeActions located={located} name={name} />
    </View>
  );
}
