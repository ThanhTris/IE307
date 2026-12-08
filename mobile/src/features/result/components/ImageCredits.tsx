import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { spacing, typography } from '../../../shared/theme/tokens';
import { AppButton, SheetDialog } from '../../../shared/ui';

/** Photo licences require credit; it lives behind one small button instead of under every picture. */
export function ImageCredits({ credits }: { credits: { name: string; attribution: string }[] }) {
  const { colors } = useShellTheme();
  const [open, setOpen] = useState(false);
  if (!credits.length) return null;
  return <>
    <AppButton label="Nguồn ảnh" variant="text" onPress={() => setOpen(true)} colors={colors} textStyle={typography.caption} />
    <SheetDialog visible={open} title="Nguồn ảnh" closeLabel="Đóng" onClose={() => setOpen(false)} colors={colors}>
      <View style={styles.list}>
        {credits.map(credit => <View key={`${credit.name}:${credit.attribution}`}>
          <Text style={[typography.bodyBold, { color: colors.text }]}>{credit.name}</Text>
          <Text selectable style={[typography.caption, { color: colors.muted }]}>{credit.attribution}</Text>
        </View>)}
      </View>
    </SheetDialog>
  </>;
}

const styles = StyleSheet.create({ list: { gap: spacing.md } });
