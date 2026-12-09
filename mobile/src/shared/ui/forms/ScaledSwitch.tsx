import { Switch, type SwitchProps } from 'react-native';
import { spaceScale, useTextScale } from '../../lib/textScale';

/** Android draws its switch about this big; the margins below keep the grown switch inside its own space. */
const NATIVE = { width: 36, height: 20 } as const;

/**
 * The system switch, grown with the text like the rest of the row (up to 1.5 times at double size). The native switch has
 * one fixed size, so it is scaled and given margins for the extra room instead of overlapping the label.
 */
export function ScaledSwitch({ style, ...props }: SwitchProps) {
  const { scale } = useTextScale();
  const grow = spaceScale(scale);
  if (grow === 1) return <Switch style={style} {...props} />;
  return <Switch {...props} style={[style, {
    transform: [{ scale: grow }],
    marginHorizontal: Math.round(((grow - 1) * NATIVE.width) / 2),
    marginVertical: Math.round(((grow - 1) * NATIVE.height) / 2),
  }]} />;
}
