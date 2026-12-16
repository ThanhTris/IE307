import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../../shared/ui/forms/ScaledText';
import * as Clipboard from 'expo-clipboard';
import Svg, { Rect } from 'react-native-svg';
import { useAppFonts } from '../../../bootstrap/AppFontProvider';
import { useShellTheme } from '../../../shared/lib/useShellTheme';
import { overlayColors } from '../../../shared/theme/tokens';
import { AppButton } from '../../../shared/ui';
import { ToastHost } from '../../../shared/ui/feedback/Toast';
import { generateQrMatrix } from '../services/joinLinks';
import { createJoinRoomOpenLink } from '../services/joinLinkUrl';
import { useScaledStyles } from '../../../shared/lib/scaledStyles';

export interface RoomQrModalProps {
  visible: boolean;
  code: string;
  onClose: () => void;
  onCopyLink?: (link: string) => void | Promise<void>;
}

export function RoomQrModal({ visible, code, onClose, onCopyLink }: RoomQrModalProps) {
  const styles = useScaledStyles(baseStyles);
  const { colors, dark } = useShellTheme();
  const { textStyle } = useAppFonts();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => {
      setCopied(false);
    }, 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const cleanCode = (code || '').trim().toUpperCase();
  const joinUrl = createJoinRoomOpenLink(cleanCode);
  const matrix = generateQrMatrix(joinUrl);
  const matrixSize = matrix.length;
  // A short phone would push "Đóng" below the fold.
  const qrPixelSize = useWindowDimensions().height < 850 ? 160 : 200;

  const handleCopy = async () => {
    try {
      if (onCopyLink) {
        await onCopyLink(joinUrl);
      } else {
        void Clipboard.setStringAsync(joinUrl).catch(() => undefined);
      }
      setCopied(true);
    } catch {
      // Do not set copied feedback on write failure
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Pressable style={[styles.backdrop, { backgroundColor: dark ? overlayColors.dark : overlayColors.light }]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Đóng mã QR">
        <SafeAreaView pointerEvents="box-none" style={styles.safeArea}>
        <Pressable
          style={[styles.card, { backgroundColor: dark ? colors.surface : '#FFFFFF', borderColor: colors.line }]}
          onPress={e => e.stopPropagation()}
          accessibilityViewIsModal
          accessibilityLabel="Mã QR phòng"
        >
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} persistentScrollbar>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }, textStyle(700)]}>
            Mã QR phòng
          </Text>
          <Text style={[styles.subtitle, { color: colors.muted }, textStyle(400)]}>
            Quét bằng camera điện thoại để mở ứng dụng và vào phòng
          </Text>

          <View testID="qr-matrix-svg" style={[styles.qrContainer, { backgroundColor: '#FFFFFF', borderColor: colors.line }]}>
            <Svg width={qrPixelSize} height={qrPixelSize} viewBox={`0 0 ${matrixSize} ${matrixSize}`}>
              {matrix.map((row, r) =>
                row.map((active, c) =>
                  active ? (
                    <Rect
                      key={`${r}-${c}`}
                      x={c}
                      y={r}
                      width={1}
                      height={1}
                      fill="#1E293B"
                    />
                  ) : null
                )
              )}
            </Svg>
          </View>

          <View style={[styles.codeBadge, { backgroundColor: colors.warm, borderColor: colors.line }]}>
            <Text style={[styles.codeLabel, { color: colors.muted }, textStyle(500)]}>MÃ PHÒNG</Text>
            <Text selectable style={[styles.codeValue, { color: colors.primary }, textStyle(700)]}>
              {cleanCode}
            </Text>
          </View>


          <View style={styles.actions}>
            <AppButton
              label={copied ? 'Đã sao chép' : 'Sao chép liên kết'}
              onPress={handleCopy}
              colors={colors}
            />
            <AppButton
              label="Đóng"
              variant="text"
              onPress={onClose}
              colors={colors}
            />
          </View>
          </ScrollView>
        </Pressable>
        </SafeAreaView>
      </Pressable>
      {visible ? <ToastHost /> : null}
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  safeArea: {
    width: '100%',
    maxHeight: '92%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    maxHeight: '100%',
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
  },
  scroll: {
    width: '100%',
  },
  scrollContent: {
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 22,
    lineHeight: 30,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  qrContainer: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  codeBadge: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  codeLabel: {
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1,
  },
  codeValue: {
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: 3,
  },
  actions: {
    width: '100%',
    gap: 12,
    marginTop: 8,
  },
});
