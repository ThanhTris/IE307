import { Image, StyleSheet, View } from 'react-native';
import { Text } from '../../../shared/ui/forms/ScaledText';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { AppButton } from '../../../shared/ui';
import { DishResultFrame } from '../components/DishResultFrame';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';
import { radii, spacing } from '../../../shared/theme/tokens';
import { resultPanel } from '../components/resultPanel';

const noConsensusCopy = {
  EMPTY_INTERSECTION: {
    reason: 'Món nào cũng có ít nhất một người chọn Không ăn.',
    tips: ['Chọn nhiều món hơn khi tạo phòng (tối đa 20 món).', 'Đổi bữa hoặc nhóm món.', 'Bớt điều kiện khẩu vị để có thêm món.'],
  },
  ALL_REMOVED: {
    reason: 'Vòng 2 đã loại hết các món còn lại.',
    tips: ['Chọn nhiều món hơn khi tạo phòng (tối đa 20 món).', 'Đổi bữa hoặc nhóm món.', 'Ở vòng 2, chỉ loại món thật sự không muốn ăn.'],
  },
} as const;

export function DishNoConsensusScreen({ reason, onHome, onNewSession }: { reason: 'EMPTY_INTERSECTION' | 'ALL_REMOVED'; onHome: () => void; onNewSession: () => void }) {
  const styles = useScaledStyles(baseStyles);
  const { colors, dark } = useShellTheme(), { textStyle } = useAppFonts(), first = reason === 'EMPTY_INTERSECTION';
  const copy = noConsensusCopy[reason] ?? noConsensusCopy.ALL_REMOVED;
  return <DishResultFrame onHome={onHome} onNewSession={onNewSession}>
    <View style={styles.body}>
      <Image source={require('../../../../assets/brand/result/empty-bowl.png')} accessible={false} resizeMode="contain" style={styles.image} />
      <Text style={[styles.round, { color: colors.text }, textStyle(600)]}>{first ? 'VÒNG 2 KHÔNG MỞ' : 'KẾT THÚC VÒNG 2'}</Text>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }, textStyle(700)]}>{first ? 'Không thể chốt được món ăn' : 'Chưa chọn được món'}</Text>
      <Text style={[styles.description, first && styles.firstDescription, { color: colors.muted }, textStyle(400)]}>{first ? 'Không còn món phù hợp sau lượt chọn Vòng\u00a01.' : 'Không còn món phù hợp sau Vòng 2.'}</Text>
      <Text testID="no-consensus-reason" style={[styles.description, { color: colors.text }, textStyle(600)]}>{copy.reason}</Text>
      <View testID="no-consensus-tips" style={[styles.tips, { backgroundColor: colors.soft, borderColor: resultPanel(colors, dark).border }]}>
        <Text accessibilityRole="header" style={[styles.tipsTitle, { color: colors.text }, textStyle(700)]}>Thử lại theo cách này</Text>
        {copy.tips.map(tip => <Text key={tip} style={[styles.tip, { color: colors.text }, textStyle(400)]}>{`•  ${tip}`}</Text>)}
      </View>
    </View>
    <View style={styles.actions}>
      <AppButton testID="no-consensus-new-room-btn" label="Tạo phòng mới" onPress={onNewSession} colors={colors} />
      <AppButton testID="no-consensus-home-btn" label="Về trang chủ" variant="secondary" onPress={onHome} colors={colors} />
    </View>
  </DishResultFrame>;
}
const baseStyles = StyleSheet.create({ actions: { gap: 12 }, body: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 20, paddingVertical: 24 }, image: { width: 160, maxWidth: '100%', height: 160, borderRadius: 32 }, round: { fontSize: 12, lineHeight: 18, textAlign: 'center' }, title: { fontSize: 28, lineHeight: 36, textAlign: 'center' }, description: { fontSize: 16, lineHeight: 25, textAlign: 'center' }, firstDescription: { fontSize: 14, lineHeight: 22 }, tips: { alignSelf: 'stretch', gap: spacing.xs, borderWidth: 1, borderRadius: radii.lg, paddingHorizontal: spacing.lg, paddingVertical: 14 }, tipsTitle: { fontSize: 14, lineHeight: 22 }, tip: { fontSize: 13, lineHeight: 20 } });
