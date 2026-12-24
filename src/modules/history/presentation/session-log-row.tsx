import type { ReactElement } from 'react';
import { View } from 'react-native';

import type { UnitPreferences } from '@modules/settings';
import { setLogDetailText, type SetLog } from '@modules/workout';
import { BodyText, Button, useTheme } from '@shared/ui';

import { logTimesText, setLabel } from './session-detail-texts';

export interface SessionLogRowProps {
  readonly exerciseName: string;
  readonly log: SetLog;
  readonly units: UnitPreferences;
  readonly onEdit: (log: SetLog) => void;
  readonly onDelete: (log: SetLog) => void;
}

/** One saved set: its values, the actual times and large Edit / Delete buttons (S4-17). */
export function SessionLogRow({
  exerciseName,
  log,
  units,
  onEdit,
  onDelete,
}: SessionLogRowProps): ReactElement {
  const { colors, spacing } = useTheme();
  const times = logTimesText(log);
  const name = `${setLabel(log).toLowerCase()} of ${exerciseName}`;
  return (
    <View
      style={{
        gap: spacing.small,
        paddingVertical: spacing.medium,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      <BodyText tone="textMuted">{setLabel(log)}</BodyText>
      <BodyText>{setLogDetailText({ log }, units)}</BodyText>
      {times === null ? null : <BodyText tone="textMuted">{times}</BodyText>}
      <View style={{ flexDirection: 'row', gap: spacing.small }}>
        {log.status === 'completed' ? (
          <View style={{ flex: 1 }}>
            <Button
              label="Edit"
              variant="secondary"
              accessibilityLabel={`Edit ${name}`}
              onPress={() => onEdit(log)}
            />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Button
            label="Delete"
            variant="secondary"
            accessibilityLabel={`Delete ${name}`}
            onPress={() => onDelete(log)}
          />
        </View>
      </View>
    </View>
  );
}
